const Source = require("../models/Source");
const NGOProfile = require("../models/NGOProfile");
const FundingOpportunity = require("../models/FundingOpportunity");

const { collectFromSource } = require("./collectorService");
const { normalizeRawItem } = require("./normalizationService");
const { findDuplicate } = require("./deduplicationService");
const { analyzeOpportunity } = require("./aiService");
const { computeRelevanceScore } = require("./scoringService");

// Profil ONG par défaut basé sur les 4 domaines d'intervention réels de l'ONG
const DEFAULT_NGO_PROFILE = {
  interventionThemes: [
    "Environnement et Développement Durable",
    "Reboisement et restauration des forêts",
    "Gestion durable des terres agricoles",
    "Changements climatiques",
    "Énergies renouvelables",
    "Genre, Inclusion et Gouvernance Locale",
    "Leadership féminin et participation des jeunes",
    "Bonne gouvernance communautaire",
    "Santé Communautaire Intégrée",
    "Hygiène et assainissement",
    "Eau potable et sécurité alimentaire",
    "Recherche, Action et Formation",
  ],
  targetGroups: ["Femmes", "Jeunes", "Communautés locales", "Élus locaux"],
  eligibleCountries: ["Guinée", "Afrique de l'Ouest"],
  organizationType: "ONG locale",
  typicalProjectBudget: { min: 10000, max: 150000, currency: "EUR" },
  yearsOfExperience: 5,
};

/**
 * Valide et convertit la date issue de l'analyse IA.
 */
function parseSafeDate(dateString) {
  if (!dateString) return null;
  const parsedDate = new Date(dateString);
  return isNaN(parsedDate.getTime()) ? null : parsedDate;
}

/**
 * Exécute le pipeline complet pour UNE source unique.
 */
async function runPipelineForSource(source) {
  const summary = { created: 0, updated: 0, skipped: 0, errors: [] };

  // 1. Récupération du profil ONG avec secours
  let ngoProfile = await NGOProfile.findOne();
  if (!ngoProfile) {
    console.warn(
      `[Pipeline] Aucun profil ONG en base. Utilisation du profil par défaut (ONG-CEG).`,
    );
    ngoProfile = DEFAULT_NGO_PROFILE;
  }

  // 2. Collecte des éléments bruts
  let rawItems = [];
  try {
    rawItems = await collectFromSource(source);
    console.log(
      `[Pipeline] Source "${source.name}" : ${rawItems.length} élément(s) récupéré(s).`,
    );
  } catch (err) {
    console.error(
      `[Pipeline Error] Échec de collecte pour ${source.name}:`,
      err.message,
    );
    await Source.findByIdAndUpdate(source._id, {
      lastStatus: "error",
      lastError: err.message,
      lastFetchedAt: new Date(),
    });
    summary.errors.push({ source: source.name, error: err.message });
    return summary;
  }

  // 3. Traitement séquentiel de chaque opportunité
  for (const rawItem of rawItems) {
    try {
      // Tolérance multi-format sur le nommage des clés
      const title = rawItem.rawTitle || rawItem.title;
      const link = rawItem.rawLink || rawItem.link || rawItem.url;

      if (!title || !link) {
        summary.skipped++;
        continue;
      }

      const itemToNormalize = { ...rawItem, rawTitle: title, rawLink: link };
      const normalized = normalizeRawItem(itemToNormalize, source);

      // Déduplication (évite les ré-analyses IA coûteuses)
      const duplicate = await findDuplicate(normalized);
      if (duplicate) {
        await FundingOpportunity.findByIdAndUpdate(duplicate._id, {
          lastSeenAt: new Date(),
        });
        summary.updated++;
        continue;
      }

      // Analyse IA avec Google AI Studio (Gemini)
      const aiResult = await analyzeOpportunity(normalized, ngoProfile);

      // Structuration des données enrichies
      const enriched = {
        ...normalized,
        deadline: parseSafeDate(aiResult.extracted?.deadline),
        budget: aiResult.extracted?.budget || {},
        countryEligibility: aiResult.extracted?.countryEligibility || [],
        themes: aiResult.extracted?.themes || [],
        organizationTypes: aiResult.extracted?.organizationTypes || [],
        requirements: aiResult.extracted?.requirements || [],
        documentsRequired: aiResult.extracted?.documentsRequired || [],
        aiSummary: aiResult.summary || null,
        aiEligibilityAnalysis: aiResult.eligibilityAnalysis || {
          verdict: "a_verifier",
          points: ["Analyse IA non exploitable"],
        },
      };

      // Calcul du score de pertinence selon les données réelles
      const { relevanceScore, relevanceBreakdown } = computeRelevanceScore(
        enriched,
        ngoProfile,
      );
      enriched.relevanceScore = relevanceScore || 0;
      enriched.relevanceBreakdown = relevanceBreakdown || [];

      // Affectation du statut automatique selon le score
      enriched.status =
        enriched.relevanceScore >= 60 ? "a_examiner" : "nouveau";

      // Persistance en BDD
      await FundingOpportunity.create(enriched);
      summary.created++;
      console.log(
        `[Pipeline OK] Ajouté : "${normalized.title}" | Score: ${enriched.relevanceScore}`,
      );
    } catch (itemErr) {
      console.error(
        `[Pipeline Item Error] "${rawItem.rawTitle || rawItem.title}":`,
        itemErr.message,
      );
      summary.errors.push({
        item: rawItem.rawTitle || rawItem.title || "Sans titre",
        error: itemErr.message,
      });
    }
  }

  // Mise à jour du statut de la source — reflète l'état réel du run,
  // pas seulement "la collecte n'a pas throw".
  const hasErrors = summary.errors.length > 0;
  const hasSuccess = summary.created > 0 || summary.updated > 0;

  let lastStatus = "ok";
  let lastError = null;

  if (hasErrors && !hasSuccess) {
    // Tous les items ont échoué (souvent : IA down, format brut inattendu)
    lastStatus = "error";
    lastError = summary.errors[0]?.error || "Échec de traitement des items";
  } else if (hasErrors && hasSuccess) {
    // Certains items sont passés, d'autres non — utile à distinguer d'un "ok" propre
    lastStatus = "partial";
    lastError = `${summary.errors.length} item(s) en échec sur ${rawItems.length}`;
  }

  await Source.findByIdAndUpdate(source._id, {
    lastStatus,
    lastError,
    lastFetchedAt: new Date(),
  });

  return summary;
}

/**
 * Exécute le pipeline complet pour l'ensemble des sources actives.
 */
async function runPipelineForAllActiveSources() {
  const sources = await Source.find({ isActive: true });
  console.log(
    `[Pipeline] Exécution sur ${sources.length} source(s) active(s)...`,
  );

  const results = [];
  for (const source of sources) {
    const summary = await runPipelineForSource(source);
    results.push({ source: source.name, ...summary });
  }

  return results;
}

module.exports = { runPipelineForSource, runPipelineForAllActiveSources };
