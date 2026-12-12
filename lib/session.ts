import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { AppUser, UserRole } from "@/lib/database";
export type { UserRole } from "@/lib/database";

export type UserSession = { userId: number; email: string; role: UserRole; accountNumber: string | null; expiresAt: number };

const SESSION_COOKIE = "northstar_session";
const SESSION_TTL = 60 * 60 * 24 * 7;

function getSecret() {
  const secret = process.env.SESSION_SECRET;
  if (secret && Buffer.byteLength(secret) >= 32) return secret;
  if (secret) throw new Error("SESSION_SECRET must contain at least 32 bytes.");
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be configured in production.");
  return "northstar-local-demo-secret-change-before-deploy";
}

export function assertSessionConfiguration() {
  getSecret();
}

function signature(value: string) {
  return createHmac("sha256", getSecret()).update(value).digest("base64url");
}

export function createSessionToken(user: AppUser) {
  const payload: UserSession = { ...user, expiresAt: Date.now() + SESSION_TTL * 1000 };
  const value = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${value}.${signature(value)}`;
}

export function readSessionToken(token: string | undefined, now: number): UserSession | null {
  if (!token) return null;
  const [value, suppliedSignature] = token.split(".");
  if (!value || !suppliedSignature) return null;
  let expected: Buffer;
  try {
    expected = Buffer.from(signature(value));
  } catch {
    return null;
  }
  const supplied = Buffer.from(suppliedSignature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const session = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as UserSession;
    if (!Number.isSafeInteger(session.userId) || typeof session.email !== "string" || !["investor", "manager"].includes(session.role) || session.expiresAt <= now) return null;
    if (session.role === "investor" && typeof session.accountNumber !== "string") return null;
    return session;
  } catch {
    return null;
  }
}

export async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await io();
  return readSessionToken(token, Date.now());
}

export async function requireRole(role: UserRole) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== role) redirect(session.role === "manager" ? "/analytics" : "/profile");
  return session;
}

export async function writeSession(user: AppUser) {
  (await cookies()).set(SESSION_COOKIE, createSessionToken(user), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_TTL,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
