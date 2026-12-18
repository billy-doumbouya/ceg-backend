const { createHmac, timingSafeEqual } = require("crypto");
const Donation = require("../models/Donation");
const GeniusPayWebhookDelivery = require("../models/GeniusPayWebhookDelivery");

const TIMESTAMP_TOLERANCE_SECONDS = 300;
const FINAL_STATUSES = new Set([
  "completed",
  "failed",
  "cancelled",
  "expired",
  "refunded",
]);

function verifySignature(rawBody, signatureHeader, timestampHeader, secret) {
  if (!rawBody || !signatureHeader || !timestampHeader || !secret) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(",").map((part) => {
      const separator = part.indexOf("=");
      return separator < 0
        ? ["", ""]
        : [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
    }),
  );
  const { t, v1 } = parts;
  if (!t || !v1 || t !== String(timestampHeader).trim()) return false;

  const timestamp = Number(t);
  if (
    !Number.isInteger(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - timestamp) > TIMESTAMP_TOLERANCE_SECONDS
  ) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${t}.`)
    .update(rawBody)
    .digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf8");
  const receivedBuffer = Buffer.from(v1, "utf8");
  return (
    expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer)
  );
}

function getEventStatus(event) {
  return event.new_status || event.data?.status || "";
}

function getPaymentReference(event) {
  return event.transaction_ref || event.data?.external_reference || "";
}

async function getVerifiedPayment(reference) {
  const apiBase = (
    process.env.GENIUSPAY_API_BASE || "https://api.geniuspay.ci/v2"
  ).replace(/\/+$/, "");
  const response = await fetch(
    `${apiBase}/payments/${encodeURIComponent(reference)}`,
    {
      headers: {
        Authorization: `Bearer ${process.env.GENIUSPAY_SECRET_KEY}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
    },
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`GeniusPay status lookup failed (${response.status})`);
  }
  return result;
}

async function handle(req, res) {
  const secret = process.env.GENIUSPAY_WEBHOOK_SECRET;
  if (!secret || !process.env.GENIUSPAY_SECRET_KEY) {
    console.error("GeniusPay webhook secrets are not configured");
    return res.status(503).send("Webhook not configured");
  }

  const signatureValid = verifySignature(
    req.rawBody,
    req.get("X-GeniusPay-Signature"),
    req.get("X-GeniusPay-Timestamp"),
    secret,
  );
  if (!signatureValid) return res.status(401).send("Invalid signature");

  const deliveryId = req.get("X-GeniusPay-Delivery");
  try {
    if (deliveryId && (await GeniusPayWebhookDelivery.exists({ deliveryId }))) {
      return res.status(200).send("Duplicate delivery");
    }

    const event = JSON.parse(req.rawBody.toString("utf8"));
    const reference = getPaymentReference(event);
    const eventStatus = getEventStatus(event);

    if (reference && FINAL_STATUSES.has(eventStatus)) {
      const donation = await Donation.findOne({ transactionId: reference });
      if (donation) {
        const payment = await getVerifiedPayment(reference);
        if (
          payment.status !== eventStatus ||
          !FINAL_STATUSES.has(payment.status) ||
          Number(payment.amount) !== donation.amount ||
          payment.currency !== donation.currency
        ) {
          throw new Error("GeniusPay payment details do not match the recorded donation");
        }

        donation.status = payment.status;
        await donation.save();
      }
    }

    if (deliveryId) {
      try {
        await GeniusPayWebhookDelivery.create({ deliveryId });
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
    }

    return res.status(200).send("Webhook processed");
  } catch (error) {
    console.error("GeniusPay webhook processing failed:", error.message);
    return res.status(500).send("Webhook processing failed");
  }
}

module.exports = { handle, verifySignature };
