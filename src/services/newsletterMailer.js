const axios = require("axios");

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const getSender = () => {
  const dedicatedSenderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const configuredSender = process.env.MAIL_FROM || "";
  const senderMatch = configuredSender.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  const sender = dedicatedSenderEmail
    ? {
        name: process.env.BREVO_SENDER_NAME || "ONG C.E.G",
        email: dedicatedSenderEmail,
      }
    : senderMatch
      ? {
          name: senderMatch[1].replace(/^["']|["']$/g, "").trim(),
          email: senderMatch[2].trim(),
        }
      : {
          name: process.env.BREVO_SENDER_NAME || "ONG C.E.G",
          email: configuredSender.trim(),
        };

  if (
    !process.env.BREVO_API_KEY ||
    !sender.email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender.email)
  ) {
    const error = new Error(
      "Configuration Brevo incomplète : définissez BREVO_API_KEY et BREVO_SENDER_EMAIL (ou MAIL_FROM avec un expéditeur valide).",
    );
    error.statusCode = 500;
    error.code = "BREVO_CONFIG_MISSING";
    throw error;
  }

  return sender;
};

const getPublicSiteUrl = () => {
  const configuredUrls = [
    process.env.NEWSLETTER_PUBLIC_SITE_URL,
    ...(process.env.CLIENT_URL || "").split(","),
  ];

  for (const configuredUrl of configuredUrls) {
    if (!configuredUrl?.trim()) continue;

    try {
      const url = new URL(configuredUrl.trim());
      const isLocalhost =
        url.hostname === "localhost" ||
        url.hostname === "127.0.0.1" ||
        url.hostname === "::1" ||
        url.hostname.endsWith(".localhost");
      if (
        (url.protocol === "https:" || url.protocol === "http:") &&
        !isLocalhost
      ) {
        return url.origin;
      }
    } catch {
      // Ignore malformed origins and try the next configured URL.
    }
  }

  return "https://www.clubenvironnementaldeguinee.org";
};

const getUnsubscribePageUrl = (token) =>
  `${getPublicSiteUrl()}/newsletter/unsubscribe/${encodeURIComponent(token)}`;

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
              <img src="${escapeHtml(`${getPublicSiteUrl()}/logo.png`)}" width="96" alt="ONG C.E.G" style="display:block;width:96px;height:auto;margin:0 auto 14px;">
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
  to,
  subject,
  text,
  contentHtml,
  unsubscribeToken,
}) => {
  const sender = getSender();
  const payload = {
    sender,
    to: [{ email: to }],
    subject,
    textContent: `${text}\n\nSe désabonner : ${getUnsubscribePageUrl(unsubscribeToken)}`,
    htmlContent: buildHtml({
      subject,
      content: contentHtml,
      unsubscribeUrl: getUnsubscribePageUrl(unsubscribeToken),
    }),
  };
  if (process.env.MAIL_TO) {
    payload.replyTo = { email: process.env.MAIL_TO.trim() };
  }

  try {
    const response = await axios.post(
      "https://api.brevo.com/v3/smtp/email",
      payload,
      {
        headers: {
          accept: "application/json",
          "api-key": process.env.BREVO_API_KEY,
          "content-type": "application/json",
        },
        timeout: 20000,
      },
    );
    return response.data;
  } catch (error) {
    error.providerMessage =
      typeof error.response?.data?.message === "string"
        ? error.response.data.message
        : error.message;
    error.code =
      error.response?.data?.code ||
      (error.response?.status
        ? `BREVO_HTTP_${error.response.status}`
        : error.code || "BREVO_API_ERROR");
    throw error;
  }
};

module.exports = {
  getUnsubscribePageUrl,
  sendNewsletterEmail,
};
