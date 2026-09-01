const crypto = require('crypto');

/**
 * Transforme un item brut collecté en squelette d'opportunité normalisé.
 * L'extraction fine (thèmes, budget, éligibilité...) se fait ensuite via aiService.
 */
function normalizeRawItem(rawItem, source) {
  const title = cleanText(rawItem.rawTitle);
  const sourceUrl = rawItem.rawLink;
  const publishedAt = parseDate(rawItem.rawDate);

  return {
    title,
    sourceUrl,
    description: cleanText(rawItem.rawContent),
    publishedAt,
    funder: source.name,
    sourceId: source._id,
    contentHash: computeContentHash(title, sourceUrl),
    collectedAt: new Date(),
  };
}

function cleanText(text) {
  if (!text) return '';
  return text.replace(/\s+/g, ' ').trim();
}

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

function computeContentHash(title, url) {
  const base = `${(title || '').toLowerCase().trim()}|${(url || '').toLowerCase().trim()}`;
  return crypto.createHash('sha256').update(base).digest('hex');
}

module.exports = { normalizeRawItem, computeContentHash, cleanText };
