import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { User } from "@/generated/prisma/client";

export const SESSION_COOKIE = "wc_session";
const SESSION_TTL_DAYS = 30;
const MAGIC_LINK_TTL_MINUTES = 20;

export function generateToken(): string {
  return randomBytes(32).toString("hex");
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function minutesFromNow(minutes: number): Date {
  return new Date(Date.now() + minutes * 60 * 1000);
}

/**
 * A member's account is only "complete" — and allowed into the community —
 * when it carries a real first name, last name, email and profile photo.
 */
export function isProfileComplete(user: Pick<User, "firstName" | "lastName" | "email" | "photoUrl">): boolean {
  return Boolean(user.firstName?.trim() && user.lastName?.trim() && user.email?.trim() && user.photoUrl?.trim());
}

/** Create an active login session and set the cookie. */
export async function startSession(userId: string): Promise<void> {
  const token = generateToken();
  await prisma.session.create({
    data: { token, userId, kind: "ACTIVE", expiresAt: daysFromNow(SESSION_TTL_DAYS) },
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: daysFromNow(SESSION_TTL_DAYS),
  });
}

/** Clear the current session (sign out). */
export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { token } });
  }
  store.delete(SESSION_COOKIE);
}

/** Return the signed-in, active member — or null. */
export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!session || session.kind !== "ACTIVE" || session.expiresAt < new Date()) {
    return null;
  }
  if (session.user.status !== "ACTIVE") {
    return null;
  }
  return session.user;
}

/** Require an active member, else redirect to /login. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Require an admin, else redirect. */
export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/");
  return user;
}

/** Where a signed-in user should land: members must finish "Start here" first. */
export function landingPath(user: Pick<User, "role" | "onboardedAt">): string {
  if (user.role === "MEMBER" && !user.onboardedAt) return "/start-here";
  return "/channels/hiring-now";
}

/**
 * Create a pending magic-login token for an existing member and return the
 * absolute verify URL. In the MVP we surface this link in the UI instead of
 * emailing it; wiring an email service later only changes how it's delivered.
 */
export async function createMagicLink(email: string, baseUrl: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || user.status !== "ACTIVE") return null;

  const token = generateToken();
  await prisma.session.create({
    data: { token, userId: user.id, kind: "PENDING_LOGIN", expiresAt: minutesFromNow(MAGIC_LINK_TTL_MINUTES) },
  });
  return `${baseUrl}/auth/verify?token=${token}`;
}

/**
 * Consume a magic-login token: promote it to an active session and set the
 * cookie. Returns true on success.
 */
export async function consumeMagicLink(token: string): Promise<boolean> {
  const pending = await prisma.session.findUnique({ where: { token } });
  if (!pending || pending.kind !== "PENDING_LOGIN" || pending.expiresAt < new Date()) {
    return false;
  }
  // Burn the one-time token, then open a fresh active session.
  await prisma.session.delete({ where: { id: pending.id } });
  await startSession(pending.userId);
  return true;
}
