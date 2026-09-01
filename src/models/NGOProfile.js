const mongoose = require('mongoose');

/**
 * Un seul document actif à la fois (singleton logique).
 * Configurable par l'admin dans une page "Paramètres > Profil ONG".
 */
const NGOProfileSchema = new mongoose.Schema({
  organizationType: { type: String, default: 'ONG' },
  interventionThemes: [{ type: String }],     // ex: ["éducation", "jeunesse", "santé"]
  targetGroups: [{ type: String }],           // ex: ["jeunes", "femmes", "réfugiés"]
  eligibleCountries: [{ type: String }],      // pays où l'ONG opère / est enregistrée
  regions: [{ type: String }],
  yearsOfExperience: { type: Number },
  typicalProjectBudget: {
    min: Number,
    max: Number,
    currency: { type: String, default: 'USD' },
  },
  languages: [{ type: String }],
  partners: [{ type: String }],
  legalConstraints: [{ type: String }],       // ex: "pas de sous-traitance", "statut local requis"
  scoringWeights: {
    geo: { type: Number, default: 25 },
    theme: { type: Number, default: 25 },
    orgType: { type: Number, default: 15 },
    targetGroup: { type: Number, default: 10 },
    budget: { type: Number, default: 10 },
    experience: { type: Number, default: 10 },
    other: { type: Number, default: 5 },
  },
}, { timestamps: true });

module.exports = mongoose.model('NGOProfile', NGOProfileSchema);
