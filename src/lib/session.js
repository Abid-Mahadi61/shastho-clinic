import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "./db.js";
import { IDLE_TIMEOUT_MINUTES } from "./config.js";

export const SESSION_COOKIE = "shastho_session";
const SESSION_HOURS = 12;

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a server-side session row and sets the httpOnly cookie. Only the token's hash is stored. */
export async function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);
  await prisma.session.create({
    data: { id: randomUUID(), tokenHash: hashToken(token), userId, expiresAt },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "1",
    path: "/",
    expires: expiresAt,
  });
}

/** Ends the session on the server, then clears the cookie. */
export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  jar.delete(SESSION_COOKIE);
}

/** Ends every session of a user, e.g. after deactivation or a password change. */
export async function revokeUserSessions(userId, exceptTokenHash) {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptTokenHash ? { tokenHash: { not: exceptTokenHash } } : {}) },
    data: { revokedAt: new Date() },
  });
}

/** The hash of this request's session token, or null. */
export async function currentTokenHash() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

/** Called by the client when the person is active, so a long form doesn't count as idle. */
export async function touchSession() {
  const hash = await currentTokenHash();
  if (!hash) return false;
  const { count } = await prisma.session.updateMany({
    where: {
      tokenHash: hash,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      lastSeenAt: { gt: new Date(Date.now() - IDLE_TIMEOUT_MINUTES * 60_000) },
    },
    data: { lastSeenAt: new Date() },
  });
  return count === 1;
}

/**
 * The signed-in user for this request, with permissions loaded fresh from the database
 * (so permission changes apply on the next page load), or null.
 */
export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const now = new Date();
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          permissions: true,
          department: true,
          breakGlassGrants: { where: { expiresAt: { gt: now } }, select: { patientId: true, expiresAt: true } },
        },
      },
    },
  });
  if (!session || session.revokedAt || session.expiresAt <= now) return null;
  // F1: 15 minutes idle ends the session on the server too, not only in the browser.
  if (now.getTime() - session.lastSeenAt.getTime() > IDLE_TIMEOUT_MINUTES * 60_000) {
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: now } });
    return null;
  }
  const { user } = session;
  // A deactivated user's session ends on their next request.
  if (!user.isActive) return null;
  if (now.getTime() - session.lastSeenAt.getTime() > 30_000) {
    await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: now } });
  }
  const breakGlass = new Map();
  for (const g of user.breakGlassGrants) {
    const prev = breakGlass.get(g.patientId);
    if (!prev || prev < g.expiresAt) breakGlass.set(g.patientId, g.expiresAt);
  }
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    template: user.template,
    scope: user.scope,
    isActive: user.isActive,
    departmentId: user.departmentId,
    departmentName: user.department?.name ?? null,
    patientId: user.patientId,
    mustChangePassword: user.mustChangePassword,
    permissions: new Set(user.permissions.map((p) => p.permission)),
    // patientId -> expiry of an active break-glass grant.
    breakGlass,
  };
});
