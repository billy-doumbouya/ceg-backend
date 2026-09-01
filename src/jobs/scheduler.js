const cron = require('node-cron');
const { runPipelineForAllActiveSources } = require('../services/pipelineService');

/**
 * À appeler une fois au démarrage du serveur Express (dans app.js / server.js) :
 *   require('./jobs/scheduler').start();
 *
 * Par défaut : tous les jours à 6h. Ajuster selon le nombre de sources
 * (respecter les CGU / rate limits des sources — pas de veille toutes les 5 min).
 */
function start() {
  cron.schedule('0 6 * * *', async () => {
    console.log('[funding-radar] Démarrage de la veille automatique...');
    try {
      const results = await runPipelineForAllActiveSources();
      const totalCreated = results.reduce((sum, r) => sum + r.created, 0);
      console.log(`[funding-radar] Veille terminée : ${totalCreated} nouvelles opportunités.`);
    } catch (err) {
      console.error('[funding-radar] Erreur pipeline global:', err.message);
    }
  });

  console.log('[funding-radar] Scheduler démarré (quotidien à 6h).');
}

module.exports = { start };
