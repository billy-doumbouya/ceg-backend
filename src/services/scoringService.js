/**
 * Calcule un score de 0 à 100 en combinant les champs extraits d'une opportunité
 * avec le profil de l'ONG. Déterministe et transparent (breakdown exposé au dashboard).
 * Les poids viennent du profil (ngoProfile.scoringWeights), configurables par l'admin.
 */
function computeRelevanceScore(opportunity, ngoProfile) {
  const weights = ngoProfile.scoringWeights || {};
  const breakdown = {
    geo: scoreGeo(opportunity, ngoProfile) * pct(weights.geo, 25),
    theme: scoreThemes(opportunity, ngoProfile) * pct(weights.theme, 25),
    orgType: scoreOrgType(opportunity, ngoProfile) * pct(weights.orgType, 15),
    targetGroup: scoreTargetGroup(opportunity, ngoProfile) * pct(weights.targetGroup, 10),
    budget: scoreBudget(opportunity, ngoProfile) * pct(weights.budget, 10),
    experience: scoreExperience(opportunity, ngoProfile) * pct(weights.experience, 10),
    other: 0.5 * pct(weights.other, 5), // neutre par défaut, ajustable si d'autres critères apparaissent
  };

  const total = Object.values(breakdown).reduce((sum, v) => sum + v, 0);
  return {
    relevanceScore: Math.round(total),
    relevanceBreakdown: mapValues(breakdown, v => Math.round(v)),
  };
}

function pct(weight, fallback) {
  return (typeof weight === 'number' ? weight : fallback) ; // le poids EST déjà en points sur 100
}

// Chaque fonction score* retourne un ratio 0..1, multiplié ensuite par le poids en points.
function scoreGeo(opp, profile) {
  const oppCountries = (opp.countryEligibility || []).map(c => c.toLowerCase());
  const oppRegions = (opp.regions || []).map(r => r.toLowerCase());
  const profileCountries = (profile.eligibleCountries || []).map(c => c.toLowerCase());
  const profileRegions = (profile.regions || []).map(r => r.toLowerCase());

  if (oppCountries.length === 0 && oppRegions.length === 0) return 0.5; // info manquante = incertain
  if (oppCountries.some(c => c.includes('tous pays') || c.includes('global') || c.includes('mondial'))) return 1;
  const countryMatch = profileCountries.some(c => oppCountries.includes(c));
  const regionMatch = profileRegions.some(r => oppRegions.includes(r));
  return (countryMatch || regionMatch) ? 1 : 0;
}

function scoreThemes(opp, profile) {
  return jaccardOverlapRatio(opp.themes, profile.interventionThemes);
}

function scoreOrgType(opp, profile) {
  const types = (opp.organizationTypes || []).map(t => t.toLowerCase());
  if (types.length === 0) return 0.5;
  return types.some(t => t.includes('ong') || t.includes('association') || t.includes(profile.organizationType?.toLowerCase() || '')) ? 1 : 0.3;
}

function scoreTargetGroup(opp, profile) {
  // Approximé via le recoupement thèmes/requirements avec les groupes cibles du profil,
  // car "targetGroups" n'est pas toujours un champ explicite côté opportunité.
  const text = `${(opp.requirements || []).join(' ')} ${opp.description || ''}`.toLowerCase();
  const groups = profile.targetGroups || [];
  if (groups.length === 0) return 0.5;
  const matches = groups.filter(g => text.includes(g.toLowerCase())).length;
  return matches > 0 ? Math.min(1, matches / groups.length) : 0.3;
}

function scoreBudget(opp, profile) {
  const oppMax = opp.budget?.max;
  const oppMin = opp.budget?.min;
  const profMin = profile.typicalProjectBudget?.min;
  const profMax = profile.typicalProjectBudget?.max;
  if (!oppMax && !oppMin) return 0.5; // info manquante
  if (!profMin && !profMax) return 0.5;
  const overlap = Math.min(oppMax || Infinity, profMax || Infinity) >= Math.max(oppMin || 0, profMin || 0);
  return overlap ? 1 : 0.2;
}

function scoreExperience(opp, profile) {
  const text = (opp.requirements || []).join(' ').toLowerCase();
  const yearsRequiredMatch = text.match(/(\d+)\s*(ans|années|years)/);
  if (!yearsRequiredMatch) return 0.7; // pas d'exigence explicite détectée
  const yearsRequired = parseInt(yearsRequiredMatch[1], 10);
  const yearsAvailable = profile.yearsOfExperience || 0;
  return yearsAvailable >= yearsRequired ? 1 : 0.2;
}

function jaccardOverlapRatio(listA = [], listB = []) {
  const a = new Set((listA || []).map(x => x.toLowerCase()));
  const b = new Set((listB || []).map(x => x.toLowerCase()));
  if (a.size === 0 || b.size === 0) return 0.5;
  let intersection = 0;
  for (const item of a) if (b.has(item)) intersection++;
  return intersection / Math.min(a.size, b.size);
}

function mapValues(obj, fn) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fn(v)]));
}

module.exports = { computeRelevanceScore };
