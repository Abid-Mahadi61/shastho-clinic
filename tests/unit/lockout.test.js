import { describe, expect, it } from "vitest";
import { afterFailedAttempt, isLocked, minutesLeft } from "@/lib/lockout";

const now = new Date("2026-12-16T10:00:00Z");

describe("F1 lockout", () => {
  it("counts failures without locking below 5", () => {
    let u = { failedLoginCount: 0, lockedUntil: null };
    for (let i = 1; i <= 4; i += 1) {
      u = { ...u, ...afterFailedAttempt(u, now) };
      expect(u.failedLoginCount).toBe(i);
      expect(u.lockedUntil).toBeNull();
    }
  });

  it("locks for 15 minutes on the 5th failure", () => {
    const next = afterFailedAttempt({ failedLoginCount: 4, lockedUntil: null }, now);
    expect(next.lockedUntil.toISOString()).toBe("2026-12-16T10:15:00.000Z");
    expect(isLocked(next, now)).toBe(true);
    expect(minutesLeft(next, now)).toBe(15);
    expect(isLocked(next, new Date("2026-12-16T10:15:01Z"))).toBe(false);
  });

  it("starts a fresh count once a lock has run out", () => {
    const next = afterFailedAttempt({ failedLoginCount: 5, lockedUntil: new Date("2026-12-16T09:00:00Z") }, now);
    expect(next).toEqual({ failedLoginCount: 1, lockedUntil: null });
  });
});
