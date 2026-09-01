const mongoose = require('mongoose');

/**
 * Représente une source de veille (site, flux RSS, API de bailleur).
 * L'admin peut activer/désactiver, ajuster la fréquence, etc.
 */
const SourceSchema = new mongoose.Schema({
  name: { type: String, required: true },          // ex: "Fonds ONU Jeunesse"
  type: { type: String, enum: ['rss', 'api', 'html'], required: true },
  url: { type: String, required: true },
  // Pour type "html": sélecteurs CSS pour extraire titre/lien/date sur une page liste
  selectors: {
    itemSelector: String,
    titleSelector: String,
    linkSelector: String,
    dateSelector: String,
  },
  isActive: { type: Boolean, default: true },
  fetchIntervalMinutes: { type: Number, default: 1440 }, // 1x/jour par défaut
  lastFetchedAt: { type: Date },
  lastStatus: { type: String, enum: ['ok', 'error', 'never_run'], default: 'never_run' },
  lastError: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Source', SourceSchema);
