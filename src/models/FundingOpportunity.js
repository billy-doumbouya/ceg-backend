const mongoose = require("mongoose");

const FundingOpportunitySchema = new mongoose.Schema(
  {
    // --- Données brutes / extraites ---
    title: { type: String, required: true },
    funder: { type: String },
    description: { type: String },
    sourceUrl: { type: String, required: true, index: true },
    applicationUrl: { type: String },
    deadline: { type: Date, index: { expireAfterSeconds: 0 } },
    publishedAt: { type: Date },
    countryEligibility: [{ type: String }],
    regions: [{ type: String }],
    themes: [{ type: String }],
    organizationTypes: [{ type: String }],
    budget: {
      min: Number,
      max: Number,
      currency: String,
    },
    duration: { type: String },
    requirements: [{ type: String }],
    documentsRequired: [{ type: String }],

    // --- Sortie IA ---
    aiSummary: { type: String },
    aiEligibilityAnalysis: {
      verdict: {
        type: String,
        enum: ["eligible", "a_verifier", "non_eligible"],
      },
      points: [{ type: String }], // liste de constats (✓/■ dans le doc de conception)
    },
    relevanceScore: { type: Number, min: 0, max: 100 },
    relevanceBreakdown: {
      geo: Number,
      theme: Number,
      orgType: Number,
      targetGroup: Number,
      budget: Number,
      experience: Number,
      other: Number,
    },

    // --- Métadonnées de gestion ---
    status: {
      type: String,
      enum: ["nouveau", "a_examiner", "favori", "traite", "masque"],
      default: "nouveau",
    },
    lastSeenAt: { type: Date, default: Date.now },
    sourceId: { type: mongoose.Schema.Types.ObjectId, ref: "Source" },
    contentHash: { type: String, index: true, unique: true, sparse: true },
    collectedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

FundingOpportunitySchema.index({
  title: "text",
  description: "text",
  themes: "text",
});

module.exports = mongoose.model("FundingOpportunity", FundingOpportunitySchema);
