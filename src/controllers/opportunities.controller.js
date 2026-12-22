const FundingOpportunity = require('../models/FundingOpportunity');
const NGOProfile = require('../models/NGOProfile');
const { runPipelineForAllActiveSources } = require('../services/pipelineService');

// GET /api/opportunities?theme=&country=&minScore=&status=&sort=
async function listOpportunities(req, res) {
  const { theme, country, minScore, status, funder, search, sort = '-relevanceScore' } = req.query;
  const filter = {};

  if (theme) filter.themes = theme;
  if (country) filter.countryEligibility = country;
  if (funder) filter.funder = funder;
  if (status) filter.status = status;
  if (minScore) filter.relevanceScore = { $gte: Number(minScore) };
  if (search) filter.$text = { $search: search };

  const opportunities = await FundingOpportunity.find(filter).sort(sort).limit(200);
  res.json(opportunities);
}

// GET /api/opportunities/:id
async function getOpportunity(req, res) {
  const opp = await FundingOpportunity.findById(req.params.id);
  if (!opp) return res.status(404).json({ error: 'Opportunité introuvable' });
  res.json(opp);
}

// PATCH /api/opportunities/:id/status  { status: 'favori' | 'traite' | 'masque' | ... }
async function updateStatus(req, res) {
  const { status } = req.body;
  const opp = await FundingOpportunity.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!opp) return res.status(404).json({ error: 'Opportunité introuvable' });
  res.json(opp);
}

// GET /api/opportunities/dashboard/summary
async function getDashboardSummary(req, res) {
  const [nouveaux, aExaminer, favoris, deadlinesProches, pertinents] = await Promise.all([
    FundingOpportunity.countDocuments({ status: 'nouveau' }),
    FundingOpportunity.countDocuments({ status: 'a_examiner' }),
    FundingOpportunity.countDocuments({ status: 'favori' }),
    FundingOpportunity.countDocuments({
      deadline: { $gte: new Date(), $lte: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
      status: { $nin: ['masque', 'traite'] },
    }),
    FundingOpportunity.countDocuments({
      relevanceScore: { $gte: 60 },
      status: { $nin: ['masque', 'traite'] },
    }),
  ]);
  res.json({ nouveaux, aExaminer, favoris, deadlinesProches, pertinents });
}

// POST /api/opportunities/run-now  (déclenchement manuel de la veille par l'admin)
async function runPipelineManually(req, res) {
  const results = await runPipelineForAllActiveSources();
  res.json({ message: 'Veille exécutée', results });
}

// GET/PUT /api/ngo-profile
async function getNgoProfile(req, res) {
  let profile = await NGOProfile.findOne();
  if (!profile) profile = await NGOProfile.create({});
  res.json(profile);
}

async function updateNgoProfile(req, res) {
  let profile = await NGOProfile.findOne();
  if (!profile) {
    profile = await NGOProfile.create(req.body);
  } else {
    Object.assign(profile, req.body);
    await profile.save();
  }
  res.json(profile);
}

module.exports = {
  listOpportunities,
  getOpportunity,
  updateStatus,
  getDashboardSummary,
  runPipelineManually,
  getNgoProfile,
  updateNgoProfile,
};
