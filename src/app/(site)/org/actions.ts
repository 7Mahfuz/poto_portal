"use server";

import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { invitations, memberships, organizations } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { orgRole, canManageOrg, inviteMember } from "@/lib/orgs";
import { audit } from "@/lib/audit";
import { PortalError } from "@/lib/submissions";

const back = (orgId: string, msg: string, extra = "") => redirect(`/org?id=${orgId}&flash=${encodeURIComponent(msg)}${extra}`);
const backErr = (orgId: string, msg: string) => redirect(`/org?id=${orgId}&error=${encodeURIComponent(msg)}`);

async function guard(orgId: string) {
  const user = await requireUser("/org");
  const db = await getDb();
  const role = await orgRole(db, orgId, user.id);
  if (!canManageOrg(role, user)) backErr(orgId, "Only owners and admins can do that.");
  return { user, db, role };
}

const profileSchema = z.object({
  orgId: z.string().uuid(),
  description: z.string().trim().max(1500),
  website: z.string().trim().max(300).refine((v) => !v || /^https:\/\//.test(v), "Website must start with https://"),
  contactEmail: z.string().trim().max(200).refine((v) => !v || /^[^\s@]+@[^\s@]+$/.test(v), "Invalid email"),
  logoUrl: z.string().trim().max(500).refine((v) => !v || /^https:\/\//.test(v), "Logo URL must start with https://"),
});

export async function updateOrgProfile(form: FormData) {
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  const orgId = String(form.get("orgId"));
  if (!parsed.success) return backErr(orgId, parsed.error.issues[0]?.message ?? "Invalid input");
  const { user, db } = await guard(orgId);
  const d = parsed.data;
  await db.update(organizations).set({ description: d.description, website: d.website || null, contactEmail: d.contactEmail || null, logoUrl: d.logoUrl || null }).where(eq(organizations.id, orgId));
  await audit(db, user, "org.profile_updated", "organization", orgId);
  back(orgId, "Organization profile saved.");
}

export async function inviteAction(form: FormData) {
  const orgId = String(form.get("orgId"));
  const { user, db } = await guard(orgId);
  let token = "";
  try {
    ({ token } = await inviteMember(db, user, orgId, String(form.get("email") ?? ""), String(form.get("role") ?? "representative")));
  } catch (e) {
    return backErr(orgId, e instanceof PortalError ? e.message : "Could not send the invitation.");
  }
  back(orgId, "Invitation sent.", `&invite=${token}`);
}

export async function revokeInviteAction(form: FormData) {
  const orgId = String(form.get("orgId"));
  const { user, db } = await guard(orgId);
  const id = String(form.get("inviteId"));
  await db.update(invitations).set({ revokedAt: new Date() }).where(and(eq(invitations.id, id), eq(invitations.organizationId, orgId)));
  await audit(db, user, "org.invitation_revoked", "organization", orgId, { inviteId: id });
  back(orgId, "Invitation revoked.");
}

export async function memberRoleAction(form: FormData) {
  const orgId = String(form.get("orgId"));
  const { user, db, role: myRole } = await guard(orgId);
  const userId = String(form.get("userId"));
  const role = String(form.get("role"));
  const remove = form.get("remove") === "1";
  if (userId === user.id && user.role !== "admin") return backErr(orgId, "You cannot change your own role.");
  const target = await orgRole(db, orgId, userId);
  if ((target === "owner" || role === "owner") && myRole !== "owner" && user.role !== "admin") return backErr(orgId, "Only owners can change owners.");
  if (target === "owner" && (remove || role !== "owner")) {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(memberships).where(and(eq(memberships.organizationId, orgId), eq(memberships.role, "owner")));
    if (n <= 1) return backErr(orgId, "An organization needs at least one owner.");
  }
  if (remove) {
    await db.delete(memberships).where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId)));
    await audit(db, user, "org.member_removed", "organization", orgId, { userId });
    return back(orgId, "Representative removed.");
  }
  if (!["owner", "admin", "representative"].includes(role)) return backErr(orgId, "Invalid role");
  await db.update(memberships).set({ role }).where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId)));
  await audit(db, user, "org.member_role_changed", "organization", orgId, { userId, role });
  back(orgId, "Role updated.");
}
