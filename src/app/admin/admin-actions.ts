"use server";

import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { organizations, tiers, users, invitations, memberships, sessions } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { parseOverrides, parseTierLimits } from "@/lib/limit-forms";
import { inviteMember, orgRole } from "@/lib/orgs";
import { PortalError } from "@/lib/submissions";
import { ORG_TYPES } from "@/lib/constants";

const go = (path: string, msg: string, tone: "flash" | "error" = "flash"): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${tone}=${encodeURIComponent(msg)}`);

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "org";

// ---------------- Organizations ----------------

const orgSchema = z.object({
  name: z.string().trim().min(2, "Enter the organization name.").max(200),
  type: z.string().refine((t) => t in ORG_TYPES, "Choose a type"),
  website: z.string().trim().max(300).optional(),
  emailDomain: z.string().trim().toLowerCase().max(120).optional(),
  tierId: z.string().min(1),
  ownerEmail: z.string().trim().toLowerCase().email("Enter the first representative's email.").optional().or(z.literal("")),
});

export async function createOrgAction(form: FormData) {
  const admin = await requireAdmin();
  const parsed = orgSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) go("/admin/organizations", parsed.error.issues[0]?.message ?? "Invalid input", "error");
  const d = parsed.data!;
  const db = await getDb();
  let slug = slugify(d.name);
  if (await db.query.organizations.findFirst({ where: eq(organizations.slug, slug) })) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  const [org] = await db
    .insert(organizations)
    .values({ name: d.name, slug, type: d.type, website: d.website || null, emailDomain: d.emailDomain?.replace(/^@/, "") || null, tierId: d.tierId, verified: true })
    .returning();
  await audit(db, admin, "org.created", "organization", org.id, { name: org.name, tier: org.tierId });
  let extra = "";
  if (d.ownerEmail) {
    try {
      const { token } = await inviteMember(db, admin, org.id, d.ownerEmail, "owner");
      extra = `&invite=${token}`;
    } catch (e) {
      return go(`/admin/organizations/${org.id}`, `Organization created, but the invitation failed: ${e instanceof Error ? e.message : ""}`, "error");
    }
  }
  redirect(`/admin/organizations/${org.id}?flash=${encodeURIComponent(`${org.name} created${d.ownerEmail ? " and the owner invited" : ""}.`)}${extra}`);
}

export async function updateOrgAction(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const db = await getDb();
  const before = await db.query.organizations.findFirst({ where: eq(organizations.id, id) });
  if (!before) go("/admin/organizations", "Not found", "error");
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2) go(`/admin/organizations/${id}`, "Name is too short.", "error");
  const patch = {
    name,
    type: String(form.get("type") ?? before!.type),
    website: String(form.get("website") ?? "").trim() || null,
    description: String(form.get("description") ?? "").trim(),
    contactEmail: String(form.get("contactEmail") ?? "").trim() || null,
    emailDomain: String(form.get("emailDomain") ?? "").trim().toLowerCase().replace(/^@/, "") || null,
    tierId: String(form.get("tierId") ?? before!.tierId),
    verified: form.get("verified") === "on",
    status: form.get("status") === "suspended" ? "suspended" : "active",
    limitOverrides: parseOverrides(form),
  };
  await db.update(organizations).set(patch).where(eq(organizations.id, id));
  await audit(db, admin, "org.updated", "organization", id, {
    tier: before!.tierId !== patch.tierId ? `${before!.tierId} → ${patch.tierId}` : undefined,
    status: before!.status !== patch.status ? patch.status : undefined,
    overrides: patch.limitOverrides,
  });
  go(`/admin/organizations/${id}`, "Organization saved. New limits apply immediately.");
}

export async function adminInviteAction(form: FormData) {
  const admin = await requireAdmin();
  const orgId = String(form.get("orgId"));
  const db = await getDb();
  try {
    const { token } = await inviteMember(db, admin, orgId, String(form.get("email") ?? ""), String(form.get("role") ?? "representative"));
    redirect(`/admin/organizations/${orgId}?flash=${encodeURIComponent("Invitation sent.")}&invite=${token}`);
  } catch (e) {
    if (e instanceof PortalError) go(`/admin/organizations/${orgId}`, e.message, "error");
    throw e;
  }
}

export async function adminRevokeInviteAction(form: FormData) {
  const admin = await requireAdmin();
  const orgId = String(form.get("orgId"));
  const db = await getDb();
  await db.update(invitations).set({ revokedAt: new Date() }).where(and(eq(invitations.id, String(form.get("inviteId"))), eq(invitations.organizationId, orgId)));
  await audit(db, admin, "org.invitation_revoked", "organization", orgId);
  go(`/admin/organizations/${orgId}`, "Invitation revoked.");
}

export async function adminMemberRoleAction(form: FormData) {
  const admin = await requireAdmin();
  const orgId = String(form.get("orgId"));
  const userId = String(form.get("userId"));
  const db = await getDb();
  const current = await orgRole(db, orgId, userId);
  if (!current) go(`/admin/organizations/${orgId}`, "Not a member.", "error");
  if (form.get("remove") === "1") {
    await db.delete(memberships).where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId)));
    await audit(db, admin, "org.member_removed", "organization", orgId, { userId });
    go(`/admin/organizations/${orgId}`, "Representative removed.");
  }
  const role = String(form.get("role"));
  if (!["owner", "admin", "representative"].includes(role)) go(`/admin/organizations/${orgId}`, "Invalid role", "error");
  await db.update(memberships).set({ role }).where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId)));
  await audit(db, admin, "org.member_role_changed", "organization", orgId, { userId, role });
  go(`/admin/organizations/${orgId}`, "Role updated.");
}

// ---------------- Tiers ----------------

export async function updateTierAction(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const db = await getDb();
  const limits = parseTierLimits(form);
  const name = String(form.get("name") ?? "").trim();
  if (!name) go("/admin/tiers", "Name is required.", "error");
  await db.update(tiers).set({ name, description: String(form.get("description") ?? "").trim(), limits, updatedAt: new Date() }).where(eq(tiers.id, id));
  await audit(db, admin, "tier.updated", "tier", id, { limits });
  go(`/admin/tiers#${id}`, `${name} saved. New limits apply immediately.`);
}

export async function createTierAction(form: FormData) {
  const admin = await requireAdmin();
  const name = String(form.get("name") ?? "").trim();
  const id = slugify(String(form.get("id") || name));
  if (!name) go("/admin/tiers", "Name is required.", "error");
  const db = await getDb();
  if (await db.query.tiers.findFirst({ where: eq(tiers.id, id) })) go("/admin/tiers", "A level with this ID already exists.", "error");
  const base = await db.query.tiers.findFirst({ where: eq(tiers.id, String(form.get("copyFrom") || "community")) });
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${tiers.sortOrder}),0)::int` }).from(tiers);
  await db.insert(tiers).values({ id, name, description: "", limits: base!.limits, sortOrder: max + 1 });
  await audit(db, admin, "tier.created", "tier", id, { copiedFrom: base!.id });
  go(`/admin/tiers#${id}`, `Access level "${name}" created from ${base!.name}. Adjust its limits below.`);
}

// ---------------- Users ----------------

export async function updateUserAction(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const db = await getDb();
  const before = await db.query.users.findFirst({ where: eq(users.id, id) });
  if (!before) go("/admin/users", "Not found", "error");
  const role = String(form.get("role"));
  const status = form.get("status") === "suspended" ? "suspended" : "active";
  if (id === admin.id && (role !== "admin" || status !== "active")) go(`/admin/users/${id}`, "You cannot demote or suspend yourself.", "error");
  if (!["admin", "editor", "contributor"].includes(role)) go(`/admin/users/${id}`, "Invalid role", "error");
  const patch = { role, status, tierId: String(form.get("tierId") ?? before!.tierId), limitOverrides: parseOverrides(form) };
  await db.update(users).set(patch).where(eq(users.id, id));
  if (status === "suspended") await db.delete(sessions).where(eq(sessions.userId, id));
  await audit(db, admin, "user.updated", "user", id, {
    role: before!.role !== role ? `${before!.role} → ${role}` : undefined,
    status: before!.status !== status ? status : undefined,
    tier: before!.tierId !== patch.tierId ? `${before!.tierId} → ${patch.tierId}` : undefined,
    overrides: patch.limitOverrides,
  });
  go(`/admin/users/${id}`, "User saved.");
}
