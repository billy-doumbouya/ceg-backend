require("dotenv").config();

const path = require("path");
// S'assure de pointer directement vers le fichier .env à la racine de ceg-backend
require("dotenv").config({ path: path.join(__dirname, "../../.env") });
const mongoose = require("mongoose");
const Source = require("../models/Source");

// 🌐 Collection complète des sources d'appels à projets
const ALL_SOURCES = [
  // ==========================================
  // 1. ORGANISATIONS INTERNATIONALES & DEVT
  // ==========================================
  {
    name: "France Volontaires - Appels à projets",
    url: "https://www.france-volontaires.org/feed/",
    type: "rss",
    isActive: true,
  },
  {
    name: "Coordination SUD - Offres & Appels",
    url: "https://www.coordinationsud.org/feed/",
    type: "rss",
    isActive: true,
  },
  {
    name: "AFD - Agence Française de Développement",
    url: "https://www.afd.fr/fr/actualites/rss",
    type: "rss",
    isActive: true,
  },
  {
    name: "Union Européenne - Grants & Tenders (EU)",
    url: "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-search",
    type: "web",
    isActive: true,
  },
  {
    name: "USAID - Work with USAID",
    url: "https://www.usaid.gov/work-usaid/get-grant-or-contract",
    type: "web",
    isActive: true,
  },
  {
    name: "PNUD / UNDP Grants & Funding",
    url: "https://procurement-notices.undp.org/",
    type: "web",
    isActive: true,
  },
  {
    name: "Global Affairs Canada / Affaires Mondiales Canada",
    url: "https://www.international.gc.ca/world-monde/funding-financement/index.aspx",
    type: "web",
    isActive: true,
  },

  // ==========================================
  // 2. CLIMAT, ENVIRONNEMENT & DÉVELOPPEMENT DURABLE
  // ==========================================
  {
    name: "Fonds Vert pour le Climat (Green Climate Fund)",
    url: "https://www.greenclimate.fund/rfps",
    type: "web",
    isActive: true,
  },
  {
    name: "Global Environment Facility (GEF) Small Grants",
    url: "https://sgp.undp.org/",
    type: "web",
    isActive: true,
  },
  {
    name: "Fondation MAVA - Projets & Financements",
    url: "https://mava-foundation.org/",
    type: "web",
    isActive: true,
  },
  {
    name: "FFEM - Fonds Français pour l'Environnement Mondial",
    url: "https://www.ffem.fr/fr/appels-projets",
    type: "web",
    isActive: true,
  },

  // ==========================================
  // 3. DROITS HUMAINS, GENRE & DÉMOCRATIE
  // ==========================================
  {
    name: "Global Fund for Women",
    url: "https://www.globalfundforwomen.org/apply-for-a-grant/",
    type: "web",
    isActive: true,
  },
  {
    name: "NED - National Endowment for Democracy",
    url: "https://www.ned.org/apply-for-grant/en/",
    type: "web",
    isActive: true,
  },
  {
    name: "Open Society Foundations (OSF) Grants",
    url: "https://www.opensocietyfoundations.org/grants",
    type: "web",
    isActive: true,
  },
  {
    name: "Fonds Canadien d'Initiatives Locales (FCIL)",
    url: "https://www.international.gc.ca/world-monde/funding-financement/cfli-fcil/index.aspx",
    type: "web",
    isActive: true,
  },
  {
    name: "Mama Cash - Grants for Women's Rights",
    url: "https://www.mamacash.org/en/apply-for-a-grant/",
    type: "web",
    isActive: true,
  },
  {
    name: "Front Line Defenders - Emergency Grants",
    url: "https://www.frontlinedefenders.org/en/grants",
    type: "web",
    isActive: true,
  },

  // ==========================================
  // 4. CULTURE, ÉDUCATION & JEUNESSE
  // ==========================================
  {
    name: "Organisation Internationale de la Francophonie (OIF)",
    url: "https://www.francophonie.org/appels-projets",
    type: "web",
    isActive: true,
  },
  {
    name: "Institut Français - Appels à projets culturels",
    url: "https://www.pro.institutfrancais.com/fr/offres/appels-a-projets",
    type: "web",
    isActive: true,
  },
  {
    name: "UNESCO - Appels à propositions & Fonds culturels",
    url: "https://fr.unesco.org/courier/calls-proposals",
    type: "web",
    isActive: true,
  },
  {
    name: "Fonds Prince Claus (Arts & Culture)",
    url: "https://princeclausfund.org/open-calls",
    type: "web",
    isActive: true,
  },

  // ==========================================
  // 5. PLATAFORMES D'AGRÉGATION D'APPELS À PROJETS
  // ==========================================
  {
    name: "Funds for NGOs (Global AAP)",
    url: "https://www.fundsforngos.org/feed/",
    type: "rss",
    isActive: true,
  },
  {
    name: "Opportunity Desk (Grants & Fellowships)",
    url: "https://opportunitydesk.org/feed/",
    type: "rss",
    isActive: true,
  },
  {
    name: "Youth Opportunities - Grants",
    url: "https://www.youthop.com/grants",
    type: "web",
    isActive: true,
  },
  {
    name: "Humanitarian Data Exchange / ReliefWeb Funding",
    url: "https://reliefweb.int/updates/rss.xml",
    type: "rss",
    isActive: true,
  },

  // ==========================================
  // 6. FONDATIONS PRIVÉES MAJEURES
  // ==========================================
  {
    name: "Bill & Melinda Gates Foundation Grants",
    url: "https://www.gatesfoundation.org/about/grant-seekers",
    type: "web",
    isActive: true,
  },
  {
    name: "Ford Foundation - Grants",
    url: "https://www.fordfoundation.org/work/our-grants/",
    type: "web",
    isActive: true,
  },
  {
    name: "Fondation de France - Appels à projets",
    url: "https://www.fondationdefrance.org/fr/trouver-un-financement",
    type: "web",
    isActive: true,
  },
  {
    name: "Rockefeller Foundation",
    url: "https://www.rockefellerfoundation.org/grants/",
    type: "web",
    isActive: true,
  },
  {
    name: "Fondation Pierre Fabre (Santé du Sud)",
    url: "https://www.fondationpierrefabre.org/fr/nos-actions/appels-a-projets/",
    type: "web",
    isActive: true,
  },
  {
    name: "Skoll Foundation - Social Innovation Grants",
    url: "https://skoll.org/about/skoll-awards/",
    type: "web",
    isActive: true,
  },
];

// ... gardez votre tableau ALL_SOURCES et la logique de seeding ...

async function seedSources() {
  try {
    let addedCount = 0;
    let updatedCount = 0;

    for (const src of ALL_SOURCES) {
      const res = await Source.updateOne(
        { url: src.url },
        { $setOnInsert: src },
        { upsert: true },
      );

      if (res.upsertedCount > 0) {
        addedCount++;
      } else {
        updatedCount++;
      }
    }

    console.log(
      `[Seed] Sources vérifiées : ${addedCount} ajoutée(s), ${updatedCount} déjà présente(s).`,
    );
  } catch (error) {
    console.error(
      "❌ [Seed Error] Échec de l'insertion des sources :",
      error.message,
    );
  }
}

// 🟢 Si le script est exécuté directement via CLI (ex: node src/scripts/seedSources.js)
if (require.main === module) {
  const mongoose = require("mongoose");
  const path = require("path");
  require("dotenv").config({ path: path.join(__dirname, "../../.env") });

  const mongoUri =
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ceg-db";
  mongoose.connect(mongoUri).then(async () => {
    await seedSources();
    process.exit(0);
  });
}

// 🟢 Export pour utilisation dans server.js
module.exports = { seedSources };
