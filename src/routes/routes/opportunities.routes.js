const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/opportunities.controller');
const sourcesCtrl = require('../controllers/sources.controller');

// ⚠️ Brancher ici ton middleware d'auth admin existant, ex: requireAdmin
// const { requireAdmin } = require('../../middlewares/auth');
// router.use(requireAdmin);

router.get('/opportunities', ctrl.listOpportunities);
router.get('/opportunities/dashboard/summary', ctrl.getDashboardSummary);
router.get('/opportunities/:id', ctrl.getOpportunity);
router.patch('/opportunities/:id/status', ctrl.updateStatus);
router.post('/opportunities/run-now', ctrl.runPipelineManually);

router.get('/ngo-profile', ctrl.getNgoProfile);
router.put('/ngo-profile', ctrl.updateNgoProfile);

router.get('/sources', sourcesCtrl.listSources);
router.post('/sources', sourcesCtrl.createSource);
router.patch('/sources/:id', sourcesCtrl.updateSource);
router.delete('/sources/:id', sourcesCtrl.deleteSource);

module.exports = router;
