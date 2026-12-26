import { and, eq, isNull, gt, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { invitations, memberships, organizations, users, type User } from "@/db/schema";
import { randomToken, sha256 } from "./tokens";
import { resolveContext, mergeLimits, FALLBACK_LIMITS } from "./limits";
import { audit } from "./audit";
import { sendEmail, portalUrl } from "./notify";
import { PortalError } from "./submissions";
import { MEMBER_ROLES } from "./constants";

export async function orgRole(db: DB, orgId: string, userId: string) {
  const m = await db.query.memberships.findFirst({ where: and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId)) });
  return m?.role ?? null;
}

export const canManageOrg = (role: string | null, actor: User) => role === "owner" || role === "admin" || actor.role === "admin";

export async function orgLimits(db: DB, orgId: string) {
  const org = await db.query.organizations.findFirst({ where: eq(organizations.id, orgId) });
  if (!org) throw new PortalError("Organization not found", 404);
  const tier = await db.query.tiers.findFirst({ where: (t, { eq }) => eq(t.id, org.tierId) });
  return mergeLimits(tier?.limits ?? FALLBACK_LIMITS, org.limitOverrides);
}

/** Invites a representative. Enforces the representative cap and the organization's email domain. */
export async function inviteMember(db: DB, actor: User, orgId: string, emailRaw: string, role: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new PortalError("Enter a valid email address.");
  if (!MEMBER_ROLES[role]) throw new PortalError("Invalid role.");
  const org = await db.query.organizations.findFirst({ where: eq(organizations.id, orgId) });
  if (!org) throw new PortalError("Organization not found", 404);
  const myRole = await orgRole(db, orgId, actor.id);
  if (!canManageOrg(myRole, actor)) throw new PortalError("Only owners and admins can invite representatives.", 403);
  if (role === "owner" && myRole !== "owner" && actor.role !== "admin") throw new PortalError("Only an owner can invite another owner.", 403);
  if (org.emailDomain && !email.endsWith(`@${org.emailDomain.toLowerCase()}`) && actor.role !== "admin")
    throw new PortalError(`Representatives must use an @${org.emailDomain} email address.`);

  const limits = await orgLimits(db, orgId);
  const [{ members }] = await db.select({ members: sql<number>`count(*)::int` }).from(memberships).where(eq(memberships.organizationId, orgId));
  const [{ pending }] = await db
    .select({ pending: sql<number>`count(*)::int` })
    .from(invitations)
    .where(and(eq(invitations.organizationId, orgId), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())));
  if (members + pending >= limits.maxRepresentatives)
    throw new PortalError(`Your organization can have up to ${limits.maxRepresentatives} representatives (including pending invitations). Contact Potomac24 to raise the limit.`);

  const existingUser = await db.query.users.findFirst({ where: eq(sql`lower(${users.email})`, email) });
  if (existingUser && (await orgRole(db, orgId, existingUser.id))) throw new PortalError("This person is already a member.");

  const token = randomToken();
  await db.insert(invitations).values({
    organizationId: orgId,
    email,
    role,
    tokenHash: sha256(token),
    invitedByUserId: actor.id,
    expiresAt: new Date(Date.now() + 14 * 864e5),
  });
  const link = portalUrl(`/invite/${token}`);
  await audit(db, actor, "org.member_invited", "organization", orgId, { email, role });
  await sendEmail(
    db,
    email,
    `You're invited to represent ${org.name} on Potomac24`,
    `${actor.name} invited you to join ${org.name} as a ${MEMBER_ROLES[role].toLowerCase()} on the Potomac24 Partner Portal.\n\nAccept within 14 days: ${link}\n\nAs a verified Ecosystem Partner representative you can submit press releases, photos and video for priority editorial review.`,
  );
  return { token, link };
}

export { resolveContext };
