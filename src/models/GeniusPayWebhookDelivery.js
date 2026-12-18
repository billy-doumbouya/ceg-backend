const mongoose = require("mongoose");

const geniusPayWebhookDeliverySchema = new mongoose.Schema(
  {
    deliveryId: { type: String, required: true, unique: true },
    processedAt: { type: Date, default: Date.now, expires: 604800 },
  },
  { versionKey: false },
);

module.exports = mongoose.model(
  "GeniusPayWebhookDelivery",
  geniusPayWebhookDeliverySchema,
);
