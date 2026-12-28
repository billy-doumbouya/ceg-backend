const mongoose = require("mongoose");

const newsletterSubscriberSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      maxlength: 254,
    },
    consentAt: { type: Date, required: true },
    timezone: { type: String, maxlength: 64, default: "Africa/Conakry" },
    unsubscribeTokenHash: { type: String, select: false, index: true },
    unsubscribeTokenVersion: { type: String, select: false },
    unsubscribedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model(
  "NewsletterSubscriber",
  newsletterSubscriberSchema,
);
