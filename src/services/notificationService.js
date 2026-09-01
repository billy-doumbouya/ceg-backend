const FundingOpportunity = require('../models/FundingOpportunity');

const HIGH_RELEVANCE_THRESHOLD = 70;
const DEADLINE_ALERT_DAYS = 14;

/**
 * À appeler après chaque cycle de pipeline, et/ou via un cron séparé quotidien.
 * Retourne les items à notifier ; le branchement email/Slack/notif in-app
 * dépend de ce qui existe déjà côté app (à connecter ici).
 */
async function getNewHighRelevanceOpportunities(sinceDate) {
  return FundingOpportunity.find({
    createdAt: { $gte: sinceDate },
    relevanceScore: { $gte: HIGH_RELEVANCE_THRESHOLD },
    status: { $ne: 'masque' },
  }).sort({ relevanceScore: -1 });
}

async function getUpcomingDeadlines() {
  const limitDate = new Date(Date.now() + DEADLINE_ALERT_DAYS * 24 * 60 * 60 * 1000);
  return FundingOpportunity.find({
    deadline: { $gte: new Date(), $lte: limitDate },
    status: { $nin: ['masque', 'traite'] },
  }).sort({ deadline: 1 });
}

// Point d'intégration : brancher ici l'envoi réel (email via nodemailer, notif in-app existante, etc.)
async function dispatchNotifications(items, channel = 'in_app') {
  // TODO: implémenter selon le système de notification déjà présent dans l'app.
  return items.map(item => ({ opportunityId: item._id, title: item.title, channel }));
}

module.exports = { getNewHighRelevanceOpportunities, getUpcomingDeadlines, dispatchNotifications };
