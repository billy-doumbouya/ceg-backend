const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/opportunities.controller");
const sourcesCtrl = require("../controllers/sources.controller");

// ⚠️ Middleware d'auth admin (si applicable)
// const { requireAdmin } = require('../../middlewares/auth');
// router.use(requireAdmin);

// ==========================================
// 1. PROFIL ONG
// ==========================================
router.get("/ngo-profile", ctrl.getNgoProfile);
router.put("/ngo-profile", ctrl.updateNgoProfile);

// ==========================================
// 2. ROUTES OPPORTUNITÉS SPÉCIFIQUES & ACTIONS
// ⚠️ DOIVENT ÊTRE DÉCLARÉES AVANT /opportunities/:id
// ==========================================
router.get("/opportunities/dashboard/summary", ctrl.getDashboardSummary);
router.post("/opportunities/run-now", ctrl.runPipelineManually);

// ==========================================
// 3. COLLECTION DES OPPORTUNITÉS (LISTE)
// ==========================================
router.get("/opportunities", ctrl.listOpportunities);

// ==========================================
// 4. ROUTES DYNAMIQUES AVEC PARAMÈTRE :id (EN DERNIER)
// ==========================================
router.get("/opportunities/:id", ctrl.getOpportunity);
router.patch("/opportunities/:id/status", ctrl.updateStatus);

// ==========================================
// 5. GESTION DES SOURCES
// ==========================================
router.get("/sources", sourcesCtrl.listSources);
router.post("/sources", sourcesCtrl.createSource);
router.patch("/sources/:id", sourcesCtrl.updateSource);
router.delete("/sources/:id", sourcesCtrl.deleteSource);

module.exports = router;
