const cron = require("node-cron");
const {
  runPipelineForAllActiveSources,
} = require("../services/pipelineService");
const FundingOpportunity = require("../models/FundingOpportunity");

/**
 * À appeler une fois au démarrage du serveur Express (dans app.js / server.js) :
 *   require('./jobs/scheduler').start();
 *
 * Par défaut : tous les jours à 6h. Ajuster selon le nombre de sources
 * (respecter les CGU / rate limits des sources — pas de veille toutes les 5 min).
 */
function start() {
  cron.schedule("0 6 * * *", async () => {
    console.log("[funding-radar] Démarrage de la veille automatique...");
    try {
      const results = await runPipelineForAllActiveSources();
      const totalCreated = results.reduce((sum, r) => sum + r.created, 0);
      console.log(
        `[funding-radar] Veille terminée : ${totalCreated} nouvelles opportunités.`,
      );
    } catch (err) {
      console.error("[funding-radar] Erreur pipeline global:", err.message);
    }
  });

  // ─── Nettoyage des opportunités expirées ─────────────────────────────────
  // Tous les jours à 3h (avant la veille de 6h, pour ne pas mélanger les logs
  // d'un même run). On exclut les favoris : un statut "favori" signifie que
  // l'ONG a explicitement choisi de le garder pour référence même après
  // la deadline (ex: pour candidater à la prochaine édition de l'appel).
  cron.schedule("0 3 * * *", async () => {
    console.log("[funding-radar] Nettoyage des opportunités expirées...");
    try {
      const result = await FundingOpportunity.deleteMany({
        deadline: { $lt: new Date() },
        status: { $ne: "favori" },
      });
      console.log(
        `[funding-radar] Nettoyage terminé : ${result.deletedCount} opportunité(s) expirée(s) supprimée(s).`,
      );
    } catch (err) {
      console.error("[funding-radar] Erreur nettoyage:", err.message);
    }
  });

  console.log("[funding-radar] Scheduler démarré (veille 6h, nettoyage 3h).");
}

module.exports = { start };
