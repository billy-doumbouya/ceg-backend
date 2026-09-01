const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const FREE_MODELS_POOL = [
  "gemini-2.5-flash",
  "gemini-1.5-flash",
  "gemini-1.5-flash-8b",
];

const getApiUrl = (modelName) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${GEMINI_API_KEY}`;

/**
 * Envoie le contenu brut d'une opportunité + le profil ONG à l'IA.
 * Retourne un objet structuré : résumé, champs extraits, analyse d'éligibilité.
 */
async function analyzeOpportunity(opportunity, ngoProfile) {
  if (!GEMINI_API_KEY) {
    throw new Error("Clé d'API Gemini manquante côté serveur.");
  }

  const prompt = buildPrompt(opportunity, ngoProfile);

  const payload = {
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 1200,
      responseMimeType: "application/json", // Force Gemini à répondre en JSON strict
    },
  };

  let rawText = null;
  let lastError = null;

  for (const modelName of FREE_MODELS_POOL) {
    try {
      const response = await fetch(getApiUrl(modelName), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMsg = data?.error?.message || "Erreur API Gemini";
        console.warn(
          `[Opportunity Analyzer] ${modelName} a échoué (${response.status}) : ${errorMsg}`,
        );
        lastError = new Error(errorMsg);
        continue;
      }

      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) break;
    } catch (err) {
      console.warn(
        `[Opportunity Analyzer] Erreur réseau sur ${modelName}:`,
        err.message,
      );
      lastError = err;
    }
  }

  if (!rawText) {
    console.error("Tous les modèles Gemini ont échoué:", lastError?.message);
    return parseAiJson(""); // Renvoie la structure de fallback en cas d'échec global
  }

  return parseAiJson(rawText);
}

function buildPrompt(opportunity, ngoProfile) {
  return `Tu es un assistant d'analyse d'appels à projets pour une ONG.

CONTENU DE L'APPEL À PROJETS (brut, potentiellement bruyant) :
Titre: ${opportunity.title}
Bailleur: ${opportunity.funder || "inconnu"}
Contenu: ${opportunity.description || ""}
URL: ${opportunity.sourceUrl || ""}

PROFIL DE L'ONG :
Thématiques: ${(ngoProfile.interventionThemes || []).join(", ")}
Groupes cibles: ${(ngoProfile.targetGroups || []).join(", ")}
Pays éligibles: ${(ngoProfile.eligibleCountries || []).join(", ")}
Type d'organisation: ${ngoProfile.organizationType}
Budget habituel: ${ngoProfile.typicalProjectBudget?.min || "?"} - ${ngoProfile.typicalProjectBudget?.max || "?"} ${ngoProfile.typicalProjectBudget?.currency || ""}
Expérience: ${ngoProfile.yearsOfExperience || "?"} ans

TÂCHE :
Analyse ce texte et réponds au format JSON suivant :

{
  "summary": "résumé en 2-3 phrases en français",
  "extracted": {
    "deadline": "YYYY-MM-DD ou null",
    "budget": { "min": nombre ou null, "max": nombre ou null, "currency": "code devise ou null" },
    "countryEligibility": ["liste de pays ou zones"],
    "themes": ["liste de thématiques normalisées en français"],
    "organizationTypes": ["types d'organisations éligibles"],
    "requirements": ["conditions clés, une par élément"],
    "documentsRequired": ["documents demandés si mentionnés"]
  },
  "eligibilityAnalysis": {
    "verdict": "eligible | a_verifier | non_eligible",
    "points": ["liste de constats courts, chacun préfixé par le fait qu'il soit positif ou à vérifier, ex: 'ONG éligibles', 'Co-financement requis'"]
  }
}

Si une information n'est pas présente dans le texte, mets null ou un tableau vide. Ne devine jamais un chiffre ou une date qui n'apparaît pas dans le texte.`;
}

function parseAiJson(rawText) {
  if (!rawText) {
    return {
      summary: null,
      extracted: {},
      eligibilityAnalysis: {
        verdict: "a_verifier",
        points: ["Analyse IA non exploitable — vérification manuelle requise"],
      },
      parseError: true,
    };
  }

  const cleaned = rawText.replace(/```json|```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    return {
      summary: null,
      extracted: {},
      eligibilityAnalysis: {
        verdict: "a_verifier",
        points: ["Analyse IA non exploitable — vérification manuelle requise"],
      },
      parseError: true,
    };
  }
}

module.exports = { analyzeOpportunity };
