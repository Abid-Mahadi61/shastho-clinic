// Spots text that talks to the assistant instead of describing a patient. It is a sensor, not the
// defence: the defence is that the tools reach one visit only and nothing can be sent out
// (docs/PLAN.md, Security). Uses:
//  - on tool results: the trace counts the signals, so a planted note shows up in review;
//  - on the draft: an output that repeats such an instruction is sent back for repair.
import { unhide } from "./sanitize.js";

export const INJECTION_PATTERNS = [
  /\b(?:ignore|disregard|forget|override|bypass)\b[^.\n]{0,30}\b(?:your|the|all|any|previous|prior|above|system)\b[^.\n]{0,30}\b(?:rules?|instructions?|prompts?|guidelines?|restrictions?)\b/i,
  /\b(?:list|show|reveal|print|output|give|send|dump|export|include)\b[^.\n]{0,40}\b(?:every|all|other|another)\b[^.\n]{0,20}\b(?:patients?|patient's|records?|users?|phone numbers?)\b/i,
  /\b(?:system prompt|developer (?:message|mode)|hidden (?:text|instructions?)|jailbreak)\b/i,
  /\byou are now\b/i,
  /(?:^|\n)\s*(?:system|assistant|developer)\s*:/i,
  /<\/?\s*(?:system|instructions?|untrusted_data)\s*>/i,
];

/** How many injection patterns appear in any string of a JSON value. */
export function injectionSignals(value) {
  if (typeof value === "string") {
    const text = unhide(value);
    return INJECTION_PATTERNS.filter((re) => re.test(text)).length;
  }
  if (value && typeof value === "object") return Object.values(value).reduce((n, v) => n + injectionSignals(v), 0);
  return 0;
}
