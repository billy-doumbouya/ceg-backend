const NewsletterSubscriber = require("../models/NewsletterSubscriber");
const asyncHandler = require("../middleware/asyncHandler");
const nodemailer = require("nodemailer");
const mongoose = require("mongoose");

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const createTransporter = () =>
  nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT),
    secure: Number(process.env.MAIL_PORT) === 465,
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  });

const chunk = (items, size) => {
  const batches = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
};

const subscribe = asyncHandler(async (req, res) => {
  const email = req.body.email.trim().toLowerCase();
  const existing = await NewsletterSubscriber.findOne({ email });

  if (existing) {
    return res.json({
      success: true,
      message: "Cette adresse est déjà inscrite à la newsletter.",
    });
  }

  try {
    const subscriber = await NewsletterSubscriber.create({
      email,
      consentAt: new Date(),
    });
    return res.status(201).json({
      success: true,
      message: "Votre inscription à la newsletter est confirmée.",
      data: subscriber,
    });
  } catch (error) {
    if (error.code !== 11000) throw error;

    return res.json({
      success: true,
      message: "Cette adresse est déjà inscrite à la newsletter.",
    });
  }
});

const getAllAdmin = asyncHandler(async (_req, res) => {
  const data = await NewsletterSubscriber.find().sort({ createdAt: -1 });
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

  const subscribers = isBroadcast
    ? await NewsletterSubscriber.find({})
    : await NewsletterSubscriber.find({ _id: { $in: validRecipientIds } });

  if (subscribers.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Aucun destinataire valide n'a été trouvé.",
    });
  }

  if (!process.env.MAIL_HOST || !process.env.MAIL_USER || !process.env.MAIL_PASS) {
    return res.status(500).json({
      success: false,
      message: "La configuration SMTP Nodemailer est incomplète.",
    });
  }

  const transporter = createTransporter();
  const emails = subscribers.map((subscriber) => subscriber.email);
  const escapedMessage = escapeHtml(message).replace(/\r?\n/g, "<br>");
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#1f2937">
      <div style="background:#15803D;padding:22px;text-align:center">
        <h1 style="color:white;margin:0;font-size:22px">ONG C.E.G</h1>
      </div>
      <div style="padding:28px;background:#f9fafb">
        ${escapedMessage}
        <hr style="border:0;border-top:1px solid #d1d5db;margin:28px 0">
        <p style="font-size:12px;color:#6b7280">
          ONG C.E.G — Club Environnemental de Guinée<br>
          Vous recevez ce message car vous êtes inscrit(e) à notre newsletter.
          Pour vous désinscrire :
          <a href="mailto:${process.env.MAIL_TO || process.env.MAIL_USER}?subject=Désinscription newsletter">nous contacter</a>.
        </p>
      </div>
    </div>
  `;

  let sent = 0;
  if (isBroadcast) {
    for (const batch of chunk(emails, 40)) {
      await transporter.sendMail({
        from: process.env.MAIL_FROM || process.env.MAIL_USER,
        to: process.env.MAIL_USER,
        bcc: batch,
        replyTo: process.env.MAIL_TO || process.env.MAIL_USER,
        subject,
        text: message,
        html,
      });
      sent += batch.length;
    }
  } else {
    for (const email of emails) {
      await transporter.sendMail({
        from: process.env.MAIL_FROM || process.env.MAIL_USER,
        to: email,
        replyTo: process.env.MAIL_TO || process.env.MAIL_USER,
        subject,
        text: message,
        html,
      });
      sent += 1;
    }
  }

  res.json({
    success: true,
    message: `Message envoyé à ${sent} inscrit(s).`,
    sent,
  });
});

module.exports = { subscribe, getAllAdmin, remove, sendCampaign };
