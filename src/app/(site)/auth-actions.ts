"use server";

import { redirect } from "next/navigation";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users, invitations, memberships, organizations } from "@/db/schema";
import { createSession, destroySession, hashPassword, verifyPassword, getCurrentUser, isStaff, clientIp } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { sha256 } from "@/lib/tokens";

export type FormState = { error?: string } | undefined;

const safeNext = (n: unknown) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : null);

// Simple in-memory throttle against password guessing (per IP + email).
const attempts = new Map<string, { n: number; until: number }>();

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const key = `${await clientIp()}:${email}`;
  const a = attempts.get(key);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: "Too many attempts. Try again in a few minutes." };
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(sql`lower(${users.email})`, email) });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    attempts.set(key, { n: (a?.n ?? 0) + 1, until: Date.now() + 10 * 60_000 });
    return { error: "Email or password is incorrect." };
  }
  if (user.status !== "active") return { error: "This account is suspended. Contact editor@potomac24.com." };
  attempts.delete(key);
  await createSession(user.id);
  await audit(db, user, "auth.login", "user", user.id);
  redirect(safeNext(form.get("next")) ?? (isStaff(user) ? "/admin" : "/dashboard"));
}

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  password: z.string().min(10, "Use at least 10 characters for your password.").max(200),
  jobTitle: z.string().trim().max(120).optional(),
});

export async function registerAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await getDb();
  const exists = await db.query.users.findFirst({ where: eq(sql`lower(${users.email})`, parsed.data.email) });
  if (exists) return { error: "An account with this email already exists. Sign in instead." };
  const [user] = await db
    .insert(users)
    .values({
      name: parsed.data.name,
      email: parsed.data.email,
      jobTitle: parsed.data.jobTitle || null,
      passwordHash: await hashPassword(parsed.data.password),
      role: "contributor",
      tierId: "community",
    })
    .returning();
  await audit(db, user, "auth.register", "user", user.id, { tier: "community" });
  await createSession(user.id);
  redirect(safeNext(form.get("next")) ?? "/dashboard?flash=" + encodeURIComponent("Welcome! Your community contributor account is ready."));
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

const acceptSchema = z.object({
  token: z.string().min(10),
  name: z.string().trim().min(2, "Enter your name.").max(120),
  jobTitle: z.string().trim().max(120).optional(),
  password: z.string().max(200).optional(),
});

/** Accepts an organization invitation: creates the account if needed and adds the membership. */
export async function acceptInviteAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = acceptSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await getDb();
  const inv = await db.query.invitations.findFirst({
    where: and(eq(invitations.tokenHash, sha256(parsed.data.token)), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())),
  });
  if (!inv) return { error: "This invitation is invalid, expired or already used." };
  const org = await db.query.organizations.findFirst({ where: eq(organizations.id, inv.organizationId) });
  if (!org || org.status !== "active") return { error: "This organization is not active." };

  const current = await getCurrentUser();
  let user = current && current.email.toLowerCase() === inv.email.toLowerCase() ? current : null;
  if (!user) {
    const existing = await db.query.users.findFirst({ where: eq(sql`lower(${users.email})`, inv.email.toLowerCase()) });
    if (existing) return { error: `An account for ${inv.email} already exists. Sign in with it first, then open this invitation link again.` };
    if (!parsed.data.password || parsed.data.password.length < 10) return { error: "Use at least 10 characters for your password." };
    [user] = await db
      .insert(users)
      .values({
        email: inv.email.toLowerCase(),
        name: parsed.data.name,
        jobTitle: parsed.data.jobTitle || null,
        passwordHash: await hashPassword(parsed.data.password),
        role: "contributor",
        tierId: "community",
      })
      .returning();
  }
  await db.insert(memberships).values({ organizationId: org.id, userId: user.id, role: inv.role }).onConflictDoNothing();
  await db.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, inv.id));
  await audit(db, user, "org.invitation_accepted", "organization", org.id, { email: inv.email, role: inv.role });
  if (!current || current.id !== user.id) await createSession(user.id);
  redirect("/org?flash=" + encodeURIComponent(`You are now a ${inv.role} of ${org.name}.`));
}
