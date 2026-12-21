const googleAnalyticsService = require("../services/googleAnalytics.service");

async function getDashboard(req, res) {
  try {
    const data = await googleAnalyticsService.getDashboardData();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    if (error.code === "GA_NOT_CONFIGURED") {
      return res.status(503).json({
        success: false,
        code: "GA_NOT_CONFIGURED",
        message: "Google Analytics n'est pas encore configuré sur le serveur",
      });
    }

    return res.status(502).json({
      success: false,
      code: "GA_REQUEST_FAILED",
      message: "Impossible de récupérer les données Google Analytics",
      detail: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
}

module.exports = { getDashboard };