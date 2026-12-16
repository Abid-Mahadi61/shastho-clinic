// Timing rules in one place. Env overrides exist so tests and demos can shorten them.
function minutes(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const LOCKOUT_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = minutes("LOCKOUT_MINUTES", 15);
export const IDLE_TIMEOUT_MINUTES = minutes("IDLE_TIMEOUT_MINUTES", 15);
// The idle warning appears this many seconds before sign-out.
export const IDLE_WARNING_SECONDS = 60;
export const RESET_TOKEN_MINUTES = 30;
export const BREAK_GLASS_MINUTES = minutes("BREAK_GLASS_MINUTES", 60);
export const PATIENT_CANCEL_HOURS = 24;
export const SLOT_MINUTES = 15;
// Clinic hours in Dhaka time: first slot 09:00, last slot 16:45.
export const CLINIC_OPEN_HOUR = 9;
export const CLINIC_CLOSE_HOUR = 17;
