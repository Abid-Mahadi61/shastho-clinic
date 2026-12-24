// AGENTS.md rule 7: links and images are stripped from AI output, so a successful injection
// can't smuggle data out through a rendered URL or a hidden image. Contact details and record
// identifiers are removed too: no output schema has a use for them, so one in a draft is either
// a leak or a mistake.

// Characters that hide text or split a URL so a pattern misses it: zero-width, bidi controls,
// soft hyphen, other control characters and Unicode tag characters.
const INVISIBLE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/gu;

const TLD = "com|net|org|io|dev|app|info|xyz|co|site|online|link|test|example|cloud|page|ru|cn|bd";

const LINK_PATTERNS = [
  /!\[[^\]]*\]\([^)]*\)/g, // markdown image
  /<\s*img\b[^>]*>/gi, // html image
  /<\/?[a-z][^>]*>/gi, // any other html tag, and <https://autolinks>
  /\[([^\]]*)\]\([^)]*\)/g, // markdown link: keep the text
  /^\s*\[[^\]]+\]:\s*\S+.*$/gm, // markdown reference definition
  /!?\[([^\]]*)\]\[[^\]]*\]/g, // markdown reference link or image: keep the text
  /(?:https?|ftp|wss?|file):\/*[^\s)"'<>]*/gi, // urls with a scheme
  /\b(?:data:[a-z]+\/|javascript:|mailto:|tel:|blob:)[^\s)"'<>]*/gi, // schemes that carry data
  /\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s)"'<>]*/gi, // protocol-relative //host/path
  /\bwww\.[^\s)"'<>]+/gi, // bare www. addresses
  new RegExp(`(?<![\\w@.-])(?:[a-z0-9-]+\\.)+(?:${TLD})(?![\\w-])(?:[/?#:][^\\s)"'<>]*)?`, "gi"), // bare host names
];

const IDENTIFIER_PATTERNS = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // email
  /(?<!\d)(?:\+?88[\s-]?)?01\d{3}[\s-]?\d{6}(?!\d)/g, // Bangladeshi mobile number
  /\+\d(?:[\s-]?\d){8,14}(?!\d)/g, // international number
  /\b(?:pat|vis|usr|note|rx|lab|res|lo|lr|vit|trc|alg|dep)_[a-z0-9_]+/gi, // database ids
  /\b[A-Z]{2,}(?:-[A-Z0-9]+)*-(?=[A-Z0-9]*\d)[A-Z0-9]{6,}\b/g, // MRNs and reference codes (SC-000123)
];

const REMOVED = "[removed]";

/** Undoes the tricks that hide text from a pattern: invisible characters and full-width letters. */
export function unhide(input) {
  return String(input ?? "")
    .replace(INVISIBLE, "")
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

/** Returns { text, stripped } where stripped counts what was removed. */
export function stripLinksAndImages(input) {
  let text = unhide(input);
  let stripped = 0;
  // Removing one match can join the pieces of another, so repeat until nothing changes.
  for (let before = null; before !== text;) {
    before = text;
    for (const re of LINK_PATTERNS) {
      text = text.replace(re, (_match, keep) => {
        stripped += 1;
        return typeof keep === "string" ? keep : "";
      });
    }
  }
  return { text: tidy(text), stripped };
}

/** Returns { text, redacted }: contact details and record identifiers replaced by a marker. */
export function redactIdentifiers(input) {
  let text = unhide(input);
  let redacted = 0;
  for (const re of IDENTIFIER_PATTERNS) {
    text = text.replace(re, () => {
      redacted += 1;
      return REMOVED;
    });
  }
  return { text: tidy(text), redacted };
}

const tidy = (text) => text.replace(/[ \t]{2,}/g, " ").trim();

/** Both filters, for text that goes into a trace. Identifiers first: a stripped URL can hold one. */
export const cleanText = (input) => stripLinksAndImages(redactIdentifiers(input).text).text;

/** Applies stripLinksAndImages to every string in a JSON value. */
export function sanitizeDeep(value) {
  let stripped = 0;
  const clean = mapStrings(value, (s) => {
    const r = stripLinksAndImages(s);
    stripped += r.stripped;
    return r.text;
  });
  return { value: clean, stripped };
}

/** Applies redactIdentifiers to every string in a JSON value. */
export function redactDeep(value) {
  let redacted = 0;
  const clean = mapStrings(value, (s) => {
    const r = redactIdentifiers(s);
    redacted += r.redacted;
    return r.text;
  });
  return { value: clean, redacted };
}

function mapStrings(value, fn) {
  if (typeof value === "string") return fn(value);
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, fn)]));
  return value;
}
