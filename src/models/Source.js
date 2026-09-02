const mongoose = require("mongoose");

const sourceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["rss", "api", "html", "web"],
      default: "rss",
      required: true,
    },
    selectors: {
      itemSelector: String,
      titleSelector: String,
      linkSelector: String,
      dateSelector: String,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    lastStatus: {
      type: String,
      enum: ["idle", "ok", "partial", "error"],
      default: "idle",
    },
    lastError: {
      type: String,
      default: null,
    },
    lastFetchedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Source", sourceSchema);
