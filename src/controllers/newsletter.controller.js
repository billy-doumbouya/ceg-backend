const NewsletterSubscriber = require("../models/NewsletterSubscriber");
const asyncHandler = require("../middleware/asyncHandler");
const nodemailer = require("nodemailer");
const mongoose = require("mongoose");
const path = require("path");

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
  const logoPath = path.join(
    __dirname,
    "../assets/newsletter/ceg-logo.png",
  );
  const attachments = [
    {
      filename: "ceg-logo.png",
      path: logoPath,
      cid: "ceg-logo",
    },
  ];
  const html = `
    <!doctype html>
    <html lang="fr">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>${escapeHtml(subject)}</title>
        <style>
          @media only screen and (max-width: 620px) {
            .email-shell { width: 100% !important; }
            .email-padding { padding: 24px 20px !important; }
            .email-header { padding: 20px 16px !important; }
            .email-logo { width: 88px !important; height: auto !important; }
          }
        </style>
      </head>
      <body style="margin:0;padding:0;background:#edf5f0;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#edf5f0;width:100%;">
          <tr>
            <td align="center" style="padding:24px 12px;">
              <table role="presentation" class="email-shell" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #dbe7df;">
                <tr>
                  <td class="email-header" align="center" style="background:#064e3b;padding:28px 24px;text-align:center;">
                    <img class="email-logo" src="cid:ceg-logo" width="96" alt="ONG C.E.G" style="display:block;width:96px;height:auto;margin:0 auto 14px auto;">
                    <div style="color:#ffffff;font-size:20px;font-weight:700;line-height:1.25;">ONG C.E.G</div>
                    <div style="color:#a7f3d0;font-size:13px;line-height:1.4;margin-top:5px;">Club Environnemental de Guinée</div>
                  </td>
                </tr>
                <tr>
                  <td style="height:5px;background:#16a34a;font-size:0;line-height:0;">&nbsp;</td>
                </tr>
                <tr>
                  <td class="email-padding" style="padding:36px 42px 38px;">
                    <h1 style="margin:0 0 22px 0;color:#064e3b;font-size:24px;line-height:1.25;">${escapeHtml(subject)}</h1>
                    <div style="font-size:15px;line-height:1.75;color:#374151;">${escapedMessage}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:20px 42px;background:#f8fafc;border-top:1px solid #e5e7eb;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td align="center" style="font-size:12px;line-height:1.6;color:#64748b;text-align:center;">
                          ONG C.E.G — Club Environnemental de Guinée<br>
                          Vous recevez ce message car vous êtes inscrit(e) à notre newsletter.<br>
                          <a href="mailto:${process.env.MAIL_TO || process.env.MAIL_USER}?subject=Désinscription%20newsletter" style="color:#15803d;text-decoration:underline;">Se désinscrire</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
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
        attachments,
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
        attachments,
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
