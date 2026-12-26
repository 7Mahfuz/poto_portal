import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb } from "@/db";
import { sessions, users, memberships, organizations, type User } from "@/db/schema";
import { randomToken, sha256 } from "./tokens";
import { env } from "./env";

const COOKIE = "p24_session";
const SESSION_DAYS = 30;

export const hashPassword = (pw: string) => bcrypt.hash(pw, 11);
export const verifyPassword = (pw: string, hash: string | null) => (hash ? bcrypt.compare(pw, hash) : Promise.resolve(false));

export async function createSession(userId: string) {
  const db = await getDb();
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.insert(sessions).values({ id: sha256(token), userId, expiresAt });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.appUrl.startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.id, sha256(token)));
  }
  jar.delete(COOKIE);
}

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const row = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sha256(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const user = row[0]?.user ?? null;
  if (!user || user.status !== "active") return null;
  return user;
});

export const isStaff = (u: User | null | undefined) => !!u && (u.role === "admin" || u.role === "editor");
export const isAdmin = (u: User | null | undefined) => !!u && u.role === "admin";

export async function requireUser(next?: string) {
  const u = await getCurrentUser();
  if (!u) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return u;
}

export async function requireStaff() {
  const u = await requireUser("/admin");
  if (!isStaff(u)) redirect("/dashboard");
  return u;
}

export async function requireAdmin() {
  const u = await requireStaff();
  if (!isAdmin(u)) redirect("/admin?flash=" + encodeURIComponent("Only administrators can change settings."));
  return u;
}

/** Organizations the user represents, with their role in each. */
export const getMyOrganizations = cache(async (userId: string) => {
  const db = await getDb();
  return db
    .select({ org: organizations, role: memberships.role })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(eq(memberships.userId, userId));
});

export async function clientIp() {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "local";
}

export function actorLabel(u: User | null, fallback = "Guest") {
  return u ? `${u.name} <${u.email}>` : fallback;
}
