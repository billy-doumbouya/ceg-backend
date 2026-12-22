require("dotenv").config();
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../../.env") });
const Source = require("../models/Source");

// Sources uniquement conservées lorsqu'elles sont directement récupérables
// par le collecteur RSS actuel.
const ALL_SOURCES = [
  {
    name: "France Volontaires - Appels à projets",
    url: "https://www.france-volontaires.org/feed/",
    type: "rss",
    isActive: true,
  },
  {
    name: "Funds for NGOs (Global AAP)",
    url: "https://www.fundsforngos.org/feed/",
    type: "rss",
    isActive: true,
  },
  {
    name: "Humanitarian Data Exchange / ReliefWeb Funding",
    url: "https://reliefweb.int/updates/rss.xml",
    type: "rss",
    isActive: true,
  },
];

async function seedSources() {
  try {
    let addedCount = 0;
    let updatedCount = 0;

    for (const source of ALL_SOURCES) {
      const res = await Source.updateOne(
        { url: source.url },
        { $setOnInsert: source },
        { upsert: true },
      );
      if (res.upsertedCount > 0) addedCount++;
      else updatedCount++;
    }

    const supportedUrls = ALL_SOURCES.map((source) => source.url);

    // Liste blanche: seules les sources RSS testées sont maintenues.
    // Cela retire les anciennes sources WEB, RSS non fiables et autres sources
    // qui ne sont pas prises en charge par le collecteur actuel.
    await Source.deleteMany({ url: { $nin: supportedUrls } });

    console.log(
      `[Seed] Sources vérifiées : ${addedCount} ajoutée(s), ${updatedCount} déjà présente(s). Seules les sources RSS prises en charge sont conservées.`,
    );
  } catch (error) {
    console.error("[Seed Error] Échec de l'insertion des sources :", error.message);
  }
}

module.exports = { seedSources };
