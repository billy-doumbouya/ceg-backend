const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require("path");

const LOGO_PATH = path.join(__dirname, "../assets/newsletter/ceg-logo.png");
const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const createTransporter = () => {
  const { MAIL_HOST, MAIL_PORT, MAIL_USER, MAIL_PASS } = process.env;
  const port = Number(MAIL_PORT);

  if (!MAIL_HOST || !port || !MAIL_USER || !MAIL_PASS) {
    const error = new Error(
      "Configuration SMTP incomplète : vérifiez MAIL_HOST, MAIL_PORT, MAIL_USER et MAIL_PASS.",
    );
    error.statusCode = 500;
    throw error;
  }

  if (!fs.existsSync(LOGO_PATH)) {
    const error = new Error("Logo newsletter introuvable sur le serveur.");
    error.statusCode = 500;
    throw error;
  }

  return nodemailer.createTransport({
    host: MAIL_HOST,
    port,
    secure: port === 465,
    auth: { user: MAIL_USER, pass: MAIL_PASS },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
};

const getPublicSiteUrl = () => {
  const configuredOrigin = process.env.CLIENT_URL?.split(",")[0]?.trim();
  return (configuredOrigin || "https://clubenvironnementaldeguinee.org").replace(
    /\/+$/,
    "",
  );
};

const getUnsubscribePageUrl = (token) =>
  `${getPublicSiteUrl()}/newsletter/unsubscribe/${encodeURIComponent(token)}`;

const getUnsubscribeApiUrl = (token) => {
  const apiUrl =
    process.env.API_PUBLIC_URL ||
    "https://api.clubenvironnementaldeguinee.org";
  return `${apiUrl.replace(/\/+$/, "")}/api/newsletter/unsubscribe/${encodeURIComponent(token)}`;
};

const buildHtml = ({ subject, content, unsubscribeUrl }) => `
  <!doctype html>
  <html lang="fr">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${escapeHtml(subject)}</title>
      <style>
        @media only screen and (max-width:620px) {
          .email-shell { width:100% !important; }
          .email-content { padding:24px 20px !important; }
          .email-header { padding:20px 16px !important; }
        }
      </style>
    </head>
    <body style="margin:0;padding:0;background:#edf5f0;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#edf5f0;width:100%;">
        <tr><td align="center" style="padding:24px 12px;">
          <table role="presentation" class="email-shell" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #dbe7df;">
            <tr><td class="email-header" align="center" style="background:#064e3b;padding:28px 24px;text-align:center;">
              <img src="cid:ceg-logo" width="96" alt="ONG C.E.G" style="display:block;width:96px;height:auto;margin:0 auto 14px;">
              <div style="color:#ffffff;font-size:20px;font-weight:700;">ONG C.E.G</div>
              <div style="color:#a7f3d0;font-size:13px;margin-top:5px;">Club Environnemental de Guinée</div>
            </td></tr>
            <tr><td style="height:5px;background:#16a34a;font-size:0;line-height:0;">&nbsp;</td></tr>
            <tr><td class="email-content" style="padding:36px 42px 38px;">
              <h1 style="margin:0 0 22px;color:#064e3b;font-size:24px;line-height:1.3;">${escapeHtml(subject)}</h1>
              <div style="font-size:15px;line-height:1.75;color:#374151;">${content}</div>
            </td></tr>
            <tr><td align="center" style="padding:20px 24px;background:#f8fafc;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.7;color:#64748b;">
              ONG C.E.G — Club Environnemental de Guinée<br>
              Vous recevez cet email car vous êtes inscrit(e) à notre newsletter.<br>
              <a href="${unsubscribeUrl}" style="color:#15803d;text-decoration:underline;">Se désabonner</a>
            </td></tr>
          </table>
        </td></tr>
      </table>
    </body>
  </html>
`;

const sendNewsletterEmail = async ({
  transporter,
  to,
  subject,
  text,
  contentHtml,
  unsubscribeToken,
}) => {
  const unsubscribeApiUrl = getUnsubscribeApiUrl(unsubscribeToken);
  return transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    replyTo: process.env.MAIL_TO || process.env.MAIL_USER,
    subject,
    text: `${text}\n\nSe désabonner : ${getUnsubscribePageUrl(unsubscribeToken)}`,
    html: buildHtml({
      subject,
      content: contentHtml,
      unsubscribeUrl: getUnsubscribePageUrl(unsubscribeToken),
    }),
    headers: {
      "List-Unsubscribe": `<${unsubscribeApiUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    attachments: [
      { filename: "ceg-logo.png", path: LOGO_PATH, cid: "ceg-logo" },
    ],
  });
};

module.exports = {
  createTransporter,
  getUnsubscribePageUrl,
  sendNewsletterEmail,
};
