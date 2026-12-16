// F1 lockout rules, kept pure so they can be unit tested.
import { LOCKOUT_ATTEMPTS, LOCKOUT_MINUTES } from "./config.js";

export function isLocked(user, now = new Date()) {
  return Boolean(user?.lockedUntil && new Date(user.lockedUntil) > now);
}

/** The counter and lock to store after a failed attempt. */
export function afterFailedAttempt(user, now = new Date()) {
  // A lock that has run out starts a fresh count.
  const expired = user.lockedUntil && new Date(user.lockedUntil) <= now;
  const count = (expired ? 0 : user.failedLoginCount) + 1;
  if (count >= LOCKOUT_ATTEMPTS) {
    return { failedLoginCount: count, lockedUntil: new Date(now.getTime() + LOCKOUT_MINUTES * 60_000) };
  }
  return { failedLoginCount: count, lockedUntil: null };
}

export function minutesLeft(user, now = new Date()) {
  return Math.max(1, Math.ceil((new Date(user.lockedUntil).getTime() - now.getTime()) / 60_000));
}
