// src/scripts/deactivate-broken-sources.js
// Désactive toutes les sources non-RSS qui n'ont pas de sélecteurs CSS configurés
// (elles échoueront de toute façon) — réduit fortement la durée et la charge de
// chaque run pendant qu'on configure les sélecteurs site par site.
// Lancer : node src/scripts/deactivate-broken-sources.js

require("dotenv").config();
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../../.env") });
const mongoose = require("mongoose");
const Source = require("../models/Source");

async function deactivateBrokenSources() {
  const result = await Source.updateMany(
    {
      type: { $in: ["html", "web"] },
      $or: [
        { "selectors.itemSelector": { $exists: false } },
        { "selectors.itemSelector": null },
        { "selectors.itemSelector": "" },
      ],
    },
    { $set: { isActive: false } },
  );
  console.log(
    `[Fix] ${result.modifiedCount} source(s) sans sélecteurs désactivée(s).`,
  );

  const stillActive = await Source.countDocuments({ isActive: true });
  console.log(
    `[Fix] ${stillActive} source(s) restent actives (RSS/API + HTML déjà configurées).`,
  );
}

if (require.main === module) {
  const mongoUri =
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ceg-db";
  mongoose.connect(mongoUri).then(async () => {
    await deactivateBrokenSources();
    process.exit(0);
  });
}

module.exports = { deactivateBrokenSources };
