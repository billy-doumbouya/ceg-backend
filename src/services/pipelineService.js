const Source = require('../models/Source');
const NGOProfile = require('../models/NGOProfile');
const FundingOpportunity = require('../models/FundingOpportunity');

const { collectFromSource } = require('./collectorService');
const { normalizeRawItem } = require('./normalizationService');
const { findDuplicate } = require('./deduplicationService');
const { analyzeOpportunity } = require('./aiService');
const { computeRelevanceScore } = require('./scoringService');

/**
 * Exécute le pipeline complet pour UNE source :
 * collecte -> normalisation -> déduplication -> IA -> scoring -> persistance.
 * Retourne un résumé { created, updated, skipped, errors }.
 */
async function runPipelineForSource(source) {
  const summary = { created: 0, updated: 0, skipped: 0, errors: [] };
  const ngoProfile = await NGOProfile.findOne(); // profil unique (singleton logique)

  if (!ngoProfile) {
    throw new Error('Aucun profil ONG configuré — impossible de scorer les opportunités.');
  }

  let rawItems;
  try {
    rawItems = await collectFromSource(source);
  } catch (err) {
    await Source.findByIdAndUpdate(source._id, {
      lastStatus: 'error',
      lastError: err.message,
      lastFetchedAt: new Date(),
    });
    summary.errors.push({ source: source.name, error: err.message });
    return summary;
  }

  for (const rawItem of rawItems) {
    try {
      if (!rawItem.rawTitle || !rawItem.rawLink) {
        summary.skipped++;
        continue;
      }

      const normalized = normalizeRawItem(rawItem, source);

      const duplicate = await findDuplicate(normalized);
      if (duplicate) {
        summary.skipped++;
        continue; // on ne ré-analyse pas ce qui existe déjà (maîtrise du coût IA)
      }

      // Étape IA : résumé, extraction fine, analyse d'éligibilité
      const aiResult = await analyzeOpportunity(normalized, ngoProfile);

      const enriched = {
        ...normalized,
        deadline: aiResult.extracted?.deadline ? new Date(aiResult.extracted.deadline) : null,
        budget: aiResult.extracted?.budget || {},
        countryEligibility: aiResult.extracted?.countryEligibility || [],
        themes: aiResult.extracted?.themes || [],
        organizationTypes: aiResult.extracted?.organizationTypes || [],
        requirements: aiResult.extracted?.requirements || [],
        documentsRequired: aiResult.extracted?.documentsRequired || [],
        aiSummary: aiResult.summary,
        aiEligibilityAnalysis: aiResult.eligibilityAnalysis,
      };

      const { relevanceScore, relevanceBreakdown } = computeRelevanceScore(enriched, ngoProfile);
      enriched.relevanceScore = relevanceScore;
      enriched.relevanceBreakdown = relevanceBreakdown;
      enriched.status = relevanceScore >= 60 ? 'a_examiner' : 'nouveau';

      await FundingOpportunity.create(enriched);
      summary.created++;
    } catch (itemErr) {
      summary.errors.push({ item: rawItem.rawTitle, error: itemErr.message });
    }
  }

  await Source.findByIdAndUpdate(source._id, {
    lastStatus: 'ok',
    lastError: null,
    lastFetchedAt: new Date(),
  });

  return summary;
}

/**
 * Exécute le pipeline pour toutes les sources actives.
 * À appeler depuis le scheduler ou un endpoint manuel "Lancer la veille maintenant".
 */
async function runPipelineForAllActiveSources() {
  const sources = await Source.find({ isActive: true });
  const results = [];
  for (const source of sources) {
    const summary = await runPipelineForSource(source);
    results.push({ source: source.name, ...summary });
  }
  return results;
}

module.exports = { runPipelineForSource, runPipelineForAllActiveSources };
