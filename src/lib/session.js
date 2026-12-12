import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "./db.js";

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

/**
 * The signed-in user for this request, with permissions loaded fresh from the database
 * (so permission changes apply on the next page load), or null.
 */
export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { permissions: true, department: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) return null;
  const { user } = session;
  if (!user.isActive) return null;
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
    permissions: new Set(user.permissions.map((p) => p.permission)),
  };
});
