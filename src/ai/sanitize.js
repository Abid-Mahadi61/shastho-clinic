// AGENTS.md rule 7: links and images are stripped from AI output, so a successful injection
// can't smuggle data out through a rendered URL or a hidden image.
const PATTERNS = [
  /!\[[^\]]*\]\([^)]*\)/g, // markdown image
  /<\s*img\b[^>]*>/gi, // html image
  /<\/?[a-z][^>]*>/gi, // any other html tag
  /\[([^\]]*)\]\([^)]*\)/g, // markdown link: keep the text
  /\b(?:https?|ftp|file|data|javascript):\/*[^\s)"'<>]*/gi, // urls with a scheme
  /\bwww\.[^\s)"'<>]+/gi, // bare www. addresses
];

/** Returns { text, stripped } where stripped counts what was removed. */
export function stripLinksAndImages(input) {
  let text = String(input ?? "");
  let stripped = 0;
  for (const re of PATTERNS) {
    text = text.replace(re, (_match, keep) => {
      stripped += 1;
      return typeof keep === "string" ? keep : "";
    });
  }
  return { text: text.replace(/[ \t]{2,}/g, " ").trim(), stripped };
}

/** Applies stripLinksAndImages to every string in a JSON value. */
export function sanitizeDeep(value) {
  let stripped = 0;
  const walk = (v) => {
    if (typeof v === "string") {
      const r = stripLinksAndImages(v);
      stripped += r.stripped;
      return r.text;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return { value: walk(value), stripped };
}
