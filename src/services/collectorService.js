const axios = require("axios");
const Parser = require("rss-parser");
const cheerio = require("cheerio");

// Beaucoup de portails institutionnels/fondations bloquent (403) ou timeout
// les clients sans User-Agent de navigateur (WAF, Cloudflare, etc.).
// On l'applique partout : RSS, API, HTML.
const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
};

const REQUEST_TIMEOUT_MS = 15000;

const rssParser = new Parser({
  headers: BROWSER_HEADERS,
  timeout: REQUEST_TIMEOUT_MS,
});

/**
 * Récupère les items bruts d'une source, quel que soit son type.
 * Retourne toujours un tableau d'objets bruts { rawTitle, rawLink, rawDate, rawContent }
 */
async function collectFromSource(source) {
  switch (source.type) {
    case "rss":
      return collectRss(source);
    case "api":
      return collectApi(source);
    case "html":
    case "web": // alias — même moteur de scraping que "html" (convention du schéma Source)
      return collectHtml(source);
    default:
      throw new Error(`Type de source non supporté: ${source.type}`);
  }
}

async function collectRss(source) {
  try {
    const feed = await rssParser.parseURL(source.url);
    return feed.items.map((item) => ({
      rawTitle: item.title,
      rawLink: item.link,
      rawDate: item.isoDate || item.pubDate,
      rawContent: item.contentSnippet || item.content || "",
    }));
  } catch (err) {
    // Certains flux mal formés (ex: "&" non échappé en XML) font planter le
    // parseur. On retente en assainissant le XML brut avant de le reparser,
    // plutôt que d'abandonner la source entière.
    if (!/entity name|invalid character/i.test(err.message)) throw err;

    const { data: rawXml } = await axios.get(source.url, {
      timeout: REQUEST_TIMEOUT_MS,
      headers: BROWSER_HEADERS,
    });
    const sanitized = rawXml.replace(
      /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g,
      "&amp;",
    );
    const feed = await rssParser.parseString(sanitized);
    return feed.items.map((item) => ({
      rawTitle: item.title,
      rawLink: item.link,
      rawDate: item.isoDate || item.pubDate,
      rawContent: item.contentSnippet || item.content || "",
    }));
  }
}

async function collectApi(source) {
  // Hypothèse: l'API retourne du JSON avec une liste d'items.
  // À adapter par bailleur si le format diffère (ex: mapping spécifique par source.name).
  const { data } = await axios.get(source.url, {
    timeout: REQUEST_TIMEOUT_MS,
    headers: { ...BROWSER_HEADERS, Accept: "application/json" },
  });
  const items = Array.isArray(data) ? data : data.items || data.results || [];
  return items.map((item) => ({
    rawTitle: item.title || item.name,
    rawLink: item.url || item.link,
    rawDate: item.date || item.published_at,
    rawContent: item.description || item.summary || JSON.stringify(item),
  }));
}

async function collectHtml(source) {
  // Scraping HTML — À N'UTILISER QUE si les CGU de la source l'autorisent.
  const { itemSelector, titleSelector, linkSelector, dateSelector } =
    source.selectors || {};

  // Échec explicite et immédiat si la source n'a jamais été configurée,
  // plutôt que de tenter le fetch réseau pour rien.
  if (!itemSelector) {
    throw new Error(
      `selectors.itemSelector manquant pour la source "${source.name}" — ` +
        `cette source de type "${source.type}" n'a pas encore été configurée.`,
    );
  }

  const { data: html } = await axios.get(source.url, {
    timeout: REQUEST_TIMEOUT_MS,
    headers: BROWSER_HEADERS,
  });
  const $ = cheerio.load(html);

  const items = [];
  $(itemSelector).each((_, el) => {
    const $el = $(el);
    const rawTitle = titleSelector
      ? $el.find(titleSelector).text().trim()
      : $el.text().trim();
    let rawLink = linkSelector
      ? $el.find(linkSelector).attr("href")
      : $el.attr("href");
    if (rawLink && !rawLink.startsWith("http")) {
      rawLink = new URL(rawLink, source.url).toString();
    }
    const rawDate = dateSelector ? $el.find(dateSelector).text().trim() : null;
    items.push({ rawTitle, rawLink, rawDate, rawContent: rawTitle });
  });

  // Sélecteur configuré mais qui ne matche plus rien (structure HTML changée
  // côté source) — utile à distinguer d'un vrai crash dans le dashboard.
  if (items.length === 0) {
    console.warn(
      `[Collector] "${source.name}": itemSelector "${itemSelector}" n'a matché aucun élément — ` +
        `la structure HTML de la source a peut-être changé.`,
    );
  }

  return items;
}

module.exports = { collectFromSource };
