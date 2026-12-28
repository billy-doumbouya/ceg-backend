const DEFAULT_TIME_ZONE = "Africa/Conakry";
const RESERVED_EMAIL_NAMES = new Set([
  "admin",
  "bonjour",
  "contact",
  "donotreply",
  "hello",
  "info",
  "newsletter",
  "noreply",
  "office",
  "service",
  "support",
  "team",
  "webmaster",
]);

const normalizeTimeZone = (timeZone) => {
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    return DEFAULT_TIME_ZONE;
  }

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timeZone.trim() });
    return timeZone.trim();
  } catch {
    return DEFAULT_TIME_ZONE;
  }
};

const extractNameFromEmail = (email) => {
  const localPart = String(email || "")
    .split("@")[0]
    .split("+")[0]
    .toLowerCase();
  const compactLocalPart = localPart.replace(/[._\-\d]/g, "");

  if (
    RESERVED_EMAIL_NAMES.has(compactLocalPart) ||
    RESERVED_EMAIL_NAMES.has(localPart)
  ) {
    return null;
  }

  const nameParts = localPart
    .replace(/\d+/g, " ")
    .split(/[._-]+/)
    .map((part) => part.match(/\p{L}+/gu)?.join("") || "")
    .filter((part) => part.length >= 2);

  if (
    nameParts.length === 0 ||
    (nameParts.length === 1 && nameParts[0].length > 12)
  ) {
    return null;
  }

  return nameParts
    .slice(0, 3)
    .map((part) => part[0].toLocaleUpperCase("fr-FR") + part.slice(1))
    .join(" ");
};

const getSalutation = (email, timeZone, now = new Date()) => {
  const normalizedTimeZone = normalizeTimeZone(timeZone);
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: normalizedTimeZone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  const greeting = hour >= 18 || hour < 5 ? "Bonsoir" : "Bonjour";
  const name = extractNameFromEmail(email);

  return name ? `${greeting} ${name},` : `${greeting},`;
};

module.exports = {
  DEFAULT_TIME_ZONE,
  extractNameFromEmail,
  getSalutation,
  normalizeTimeZone,
};
