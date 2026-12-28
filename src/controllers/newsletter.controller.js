const NewsletterSubscriber = require("../models/NewsletterSubscriber");
const asyncHandler = require("../middleware/asyncHandler");
const mongoose = require("mongoose");
const crypto = require("crypto");
const logger = require("../utils/logger");
const {
  createTransporter,
  sendNewsletterEmail,
} = require("../services/newsletterMailer");

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const generateUnsubscribeToken = () => crypto.randomBytes(32).toString("hex");
const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");
const deriveUnsubscribeToken = (subscriber) => {
  const secret =
    process.env.NEWSLETTER_UNSUBSCRIBE_SECRET || process.env.SESSION_SECRET;
  if (!secret) {
    const error = new Error(
      "SESSION_SECRET ou NEWSLETTER_UNSUBSCRIBE_SECRET doit être configuré pour sécuriser les liens de désabonnement.",
    );
    error.statusCode = 500;
    throw error;
  }

  return crypto
    .createHmac("sha256", secret)
    .update(`${subscriber._id}:${subscriber.unsubscribeTokenVersion}`)
    .digest("hex");
};
const formatMailErrorCode = (error) =>
  [error.code, error.responseCode].filter(Boolean).join("/") || "SMTP_ERROR";

const chunk = (items, size) => {
  const batches = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
};

const subscribe = asyncHandler(async (req, res) => {
  const email = req.body.email.trim().toLowerCase();
  const existing = await NewsletterSubscriber.findOne({ email }).select(
    "+unsubscribeTokenHash +unsubscribeTokenVersion",
  );

  if (existing && !existing.unsubscribedAt) {
    return res.json({
      success: true,
      message: "Cette adresse est déjà inscrite à la newsletter.",
    });
  }

  let transporter;
  try {
    transporter = createTransporter();
    await transporter.verify();
  } catch (error) {
    logger.error(
      `[Newsletter] Vérification SMTP échouée (${formatMailErrorCode(error)}): ${error.message}`,
    );
    transporter?.close();
    return res.status(error.statusCode || 502).json({
      success: false,
      message: `Le service email n'est pas disponible (${formatMailErrorCode(error)}). Vérifiez la configuration SMTP et consultez les logs Render.`,
    });
  }

  let subscriber;
  const previousState = existing
    ? {
        unsubscribeTokenHash: existing.unsubscribeTokenHash,
        unsubscribeTokenVersion: existing.unsubscribeTokenVersion,
        unsubscribedAt: existing.unsubscribedAt,
        consentAt: existing.consentAt,
      }
    : null;

  try {
    if (existing) {
      existing.unsubscribeTokenVersion = generateUnsubscribeToken();
      existing.unsubscribeTokenHash = hashToken(deriveUnsubscribeToken(existing));
      existing.unsubscribedAt = null;
      existing.consentAt = new Date();
      subscriber = await existing.save();
    } else {
      subscriber = new NewsletterSubscriber({
        email,
        consentAt: new Date(),
        unsubscribeTokenVersion: generateUnsubscribeToken(),
      });
      subscriber.unsubscribeTokenHash = hashToken(
        deriveUnsubscribeToken(subscriber),
      );
      await subscriber.save();
    }

    await sendNewsletterEmail({
      transporter,
      to: email,
      subject: "Votre inscription à la newsletter ONG C.E.G",
      text: "Bonjour,\n\nVotre inscription à la newsletter de l'ONG C.E.G est confirmée. Merci de votre intérêt pour nos actions.",
      contentHtml: `
        <p style="margin:0 0 16px;">Bonjour,</p>
        <p style="margin:0 0 16px;">Votre inscription à la newsletter de l'ONG C.E.G est confirmée.</p>
        <p style="margin:0;">Merci de votre intérêt pour nos actions de protection de l'environnement et de développement durable en Guinée.</p>
      `,
      unsubscribeToken: deriveUnsubscribeToken(subscriber),
    });

    return res.status(existing ? 200 : 201).json({
      success: true,
      message: "Inscription confirmée. Un email de confirmation vient de vous être envoyé.",
    });
  } catch (error) {
    logger.error(
      `[Newsletter] Email de confirmation échoué pour l'abonné (${formatMailErrorCode(error)}): ${error.message}`,
    );

    if (subscriber) {
      if (previousState) {
        existing.unsubscribeTokenHash = previousState.unsubscribeTokenHash;
        existing.unsubscribeTokenVersion = previousState.unsubscribeTokenVersion;
        existing.unsubscribedAt = previousState.unsubscribedAt;
        existing.consentAt = previousState.consentAt;
        await existing.save();
      } else {
        await NewsletterSubscriber.findByIdAndDelete(subscriber._id);
      }
    }

    if (error.code === 11000) {
      return res.json({
        success: true,
        message: "Cette adresse est déjà inscrite à la newsletter.",
      });
    }

    return res.status(502).json({
      success: false,
      message: `L'inscription n'a pas pu être confirmée par email (${formatMailErrorCode(error)}). Veuillez réessayer.`,
    });
  } finally {
    transporter.close();
  }
});

const getAllAdmin = asyncHandler(async (_req, res) => {
  const data = await NewsletterSubscriber.find()
    .select("-unsubscribeTokenHash")
    .sort({ createdAt: -1 });
  res.json({ success: true, data });
});

const remove = asyncHandler(async (req, res) => {
  const subscriber = await NewsletterSubscriber.findByIdAndDelete(req.params.id);
  if (!subscriber) {
    return res
      .status(404)
      .json({ success: false, message: "Inscription introuvable." });
  }

  res.json({ success: true, message: "Inscription supprimée." });
});

const unsubscribe = asyncHandler(async (req, res) => {
  const token = req.params.token;
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return res
      .status(400)
      .json({ success: false, message: "Lien de désabonnement invalide." });
  }

  const subscriber = await NewsletterSubscriber.findOne({
    unsubscribeTokenHash: hashToken(token),
  }).select("+unsubscribeTokenHash +unsubscribeTokenVersion");

  if (!subscriber) {
    return res.status(404).json({
      success: false,
      message: "Ce lien de désabonnement est invalide ou a expiré.",
    });
  }

  if (!subscriber.unsubscribedAt) {
    subscriber.unsubscribedAt = new Date();
    await subscriber.save();
  }

  res.json({
    success: true,
    message: "Votre adresse a été retirée de la newsletter.",
  });
});

const sendCampaign = asyncHandler(async (req, res) => {
  const { subject, message, recipientIds } = req.body;
  const isBroadcast = !Array.isArray(recipientIds) || recipientIds.length === 0;
  const validRecipientIds = Array.isArray(recipientIds)
    ? recipientIds.filter((id) => mongoose.isValidObjectId(id))
    : [];

  if (!isBroadcast && validRecipientIds.length !== recipientIds.length) {
    return res.status(400).json({
      success: false,
      message: "Une sélection de destinataire est invalide.",
    });
  }

  const subscribers = await NewsletterSubscriber.find({
    unsubscribedAt: null,
    ...(isBroadcast ? {} : { _id: { $in: validRecipientIds } }),
  }).select("+unsubscribeTokenHash +unsubscribeTokenVersion");

  if (subscribers.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Aucun destinataire valide n'a été trouvé.",
    });
  }

  let transporter;
  try {
    transporter = createTransporter();
    await transporter.verify();
  } catch (error) {
    logger.error(
      `[Newsletter] Vérification SMTP campagne échouée (${formatMailErrorCode(error)}): ${error.message}`,
    );
    transporter?.close();
    return res.status(error.statusCode || 502).json({
      success: false,
      message: `Connexion SMTP impossible (${formatMailErrorCode(error)}). Vérifiez MAIL_USER, le mot de passe d'application Gmail et MAIL_FROM; consultez les logs Render.`,
    });
  }

  let sent = 0;
  const failedEmails = [];
  const contentHtml = escapeHtml(message).replace(/\r?\n/g, "<br>");

  try {
    for (const batch of chunk(subscribers, 3)) {
      const results = await Promise.allSettled(
        batch.map(async (subscriber) => {
          if (
            !subscriber.unsubscribeTokenHash ||
            !subscriber.unsubscribeTokenVersion
          ) {
            subscriber.unsubscribeTokenVersion = generateUnsubscribeToken();
            subscriber.unsubscribeTokenHash = hashToken(
              deriveUnsubscribeToken(subscriber),
            );
            await subscriber.save();
          }

          await sendNewsletterEmail({
            transporter,
            to: subscriber.email,
            subject,
            text: message,
            contentHtml,
            unsubscribeToken: deriveUnsubscribeToken(subscriber),
          });
        }),
      );

      results.forEach((result, index) => {
        if (result.status === "fulfilled") {
          sent += 1;
        } else {
          const subscriber = batch[index];
          failedEmails.push(subscriber.email);
          logger.error(
            `[Newsletter] Échec envoi campagne (${formatMailErrorCode(result.reason)}) pour un destinataire: ${result.reason.message}`,
          );
        }
      });
    }
  } finally {
    transporter.close();
  }

  const failed = failedEmails.length;
  const messageText = failed
    ? `${sent} email(s) envoyé(s), ${failed} échec(s). Consultez les logs Render pour le diagnostic SMTP.`
    : `Message envoyé à ${sent} inscrit(s).`;

  res.status(sent === 0 ? 502 : failed > 0 ? 207 : 200).json({
    success: failed === 0,
    message: messageText,
    sent,
    failed,
    failedEmails,
  });
});

module.exports = {
  subscribe,
  getAllAdmin,
  remove,
  unsubscribe,
  sendCampaign,
};
