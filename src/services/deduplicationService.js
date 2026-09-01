const stringSimilarity = require('string-similarity');
const FundingOpportunity = require('../models/FundingOpportunity');

const TITLE_SIMILARITY_THRESHOLD = 0.85;

/**
 * Vérifie si une opportunité normalisée existe déjà en base.
 * Stratégie en cascade : hash exact -> URL exacte -> similarité de titre + même bailleur.
 * Retourne le document existant si doublon trouvé, sinon null.
 */
async function findDuplicate(normalizedItem) {
  // 1. Hash exact (titre + URL identiques)
  const byHash = await FundingOpportunity.findOne({ contentHash: normalizedItem.contentHash });
  if (byHash) return byHash;

  // 2. URL identique (même appel republié avec un titre légèrement différent)
  if (normalizedItem.sourceUrl) {
    const byUrl = await FundingOpportunity.findOne({ sourceUrl: normalizedItem.sourceUrl });
    if (byUrl) return byUrl;
  }

  // 3. Similarité de titre chez le même bailleur (candidats récents pour limiter le coût)
  const recentCandidates = await FundingOpportunity.find({
    funder: normalizedItem.funder,
    createdAt: { $gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) }, // 90 derniers jours
  }).select('title').lean();

  for (const candidate of recentCandidates) {
    const similarity = stringSimilarity.compareTwoStrings(
      candidate.title.toLowerCase(),
      normalizedItem.title.toLowerCase()
    );
    if (similarity >= TITLE_SIMILARITY_THRESHOLD) {
      return FundingOpportunity.findById(candidate._id);
    }
  }

  return null;
}

module.exports = { findDuplicate };
