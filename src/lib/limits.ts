import { and, eq, gte, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { tiers, organizations, memberships, submissions, type Limits, type LimitOverrides, type User } from "@/db/schema";

export const LIMIT_FIELDS: { key: keyof Limits; label: string; kind: "number" | "boolean"; unit?: string; help?: string }[] = [
  { key: "maxFileMb", label: "Max size per file", kind: "number", unit: "MB" },
  { key: "maxFilesPerSubmission", label: "Max files per submission", kind: "number" },
  { key: "maxTotalMbPerSubmission", label: "Max total upload per submission", kind: "number", unit: "MB" },
  { key: "submissionsPerMonth", label: "Submissions per month", kind: "number" },
  { key: "allowImages", label: "Image uploads", kind: "boolean" },
  { key: "allowVideos", label: "Video uploads", kind: "boolean" },
  { key: "allowDocuments", label: "Document uploads (PDF, Word)", kind: "boolean" },
  { key: "cloudLinksAllowed", label: "Google Drive / OneDrive / Dropbox links", kind: "boolean" },
  { key: "maxCloudLinks", label: "Max cloud links per submission", kind: "number" },
  { key: "priorityReview", label: "Priority editorial review", kind: "boolean" },
  { key: "maxRepresentatives", label: "Max representatives (organizations)", kind: "number" },
];

export const FALLBACK_LIMITS: Limits = {
  maxFileMb: 10,
  maxFilesPerSubmission: 3,
  maxTotalMbPerSubmission: 20,
  submissionsPerMonth: 2,
  allowImages: true,
  allowVideos: false,
  allowDocuments: true,
  cloudLinksAllowed: true,
  maxCloudLinks: 2,
  priorityReview: false,
  maxRepresentatives: 0,
};

export function mergeLimits(base: Limits, ...overrides: (LimitOverrides | null | undefined)[]): Limits {
  const out: Limits = { ...FALLBACK_LIMITS, ...base };
  for (const o of overrides) {
    if (!o) continue;
    for (const [k, val] of Object.entries(o)) {
      if (val !== undefined && val !== null) (out as Record<string, unknown>)[k] = val;
    }
  }
  return out;
}

export type SubmitContext = {
  submitterType: "guest" | "community" | "partner";
  tierId: string;
  tierName: string;
  organizationId: string | null;
  organizationName: string | null;
  limits: Limits;
  /** Where each limit came from, for the admin "effective limits" view. */
  sources: Partial<Record<keyof Limits, "tier" | "organization" | "user">>;
  priority: number;
};

function sourcesFor(org?: LimitOverrides | null, user?: LimitOverrides | null) {
  const s: SubmitContext["sources"] = {};
  for (const f of LIMIT_FIELDS) {
    if (user && user[f.key] !== undefined) s[f.key] = "user";
    else if (org && org[f.key] !== undefined) s[f.key] = "organization";
    else s[f.key] = "tier";
  }
  return s;
}

/**
 * Effective limits for a submission:
 *   guest                     → "guest" tier
 *   signed-in, no organization → user's tier (default "community") + user overrides
 *   on behalf of organization  → organization's tier + organization overrides + user overrides
 */
export async function resolveContext(db: DB, user: User | null, organizationId: string | null): Promise<SubmitContext> {
  if (!user) {
    const t = await db.query.tiers.findFirst({ where: eq(tiers.id, "guest") });
    const limits = mergeLimits(t?.limits ?? FALLBACK_LIMITS);
    return {
      submitterType: "guest",
      tierId: "guest",
      tierName: t?.name ?? "Guest",
      organizationId: null,
      organizationName: null,
      limits,
      sources: sourcesFor(),
      priority: limits.priorityReview ? 10 : 0,
    };
  }

  if (organizationId) {
    const m = await db.query.memberships.findFirst({
      where: and(eq(memberships.organizationId, organizationId), eq(memberships.userId, user.id)),
    });
    const org = m ? await db.query.organizations.findFirst({ where: eq(organizations.id, organizationId) }) : null;
    if (!m || !org || org.status !== "active") throw new LimitError("You are not an active representative of this organization.");
    const t = await db.query.tiers.findFirst({ where: eq(tiers.id, org.tierId) });
    const limits = mergeLimits(t?.limits ?? FALLBACK_LIMITS, org.limitOverrides, user.limitOverrides);
    return {
      submitterType: "partner",
      tierId: org.tierId,
      tierName: t?.name ?? org.tierId,
      organizationId: org.id,
      organizationName: org.name,
      limits,
      sources: sourcesFor(org.limitOverrides, user.limitOverrides),
      priority: limits.priorityReview ? 10 : 0,
    };
  }

  const t = await db.query.tiers.findFirst({ where: eq(tiers.id, user.tierId) });
  const limits = mergeLimits(t?.limits ?? FALLBACK_LIMITS, user.limitOverrides);
  return {
    submitterType: user.tierId === "partner" ? "partner" : "community",
    tierId: user.tierId,
    tierName: t?.name ?? user.tierId,
    organizationId: null,
    organizationName: null,
    limits,
    sources: sourcesFor(null, user.limitOverrides),
    priority: limits.priorityReview ? 10 : 0,
  };
}

export class LimitError extends Error {
  status = 400;
}

/** Submissions sent this calendar month by the same organization, user or guest email. */
export async function submissionsThisMonth(
  db: DB,
  by: { organizationId?: string | null; userId?: string | null; guestEmail?: string | null },
  excludeId?: string,
) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const conds = [gte(submissions.submittedAt, start)];
  if (excludeId) conds.push(ne(submissions.id, excludeId));
  if (by.organizationId) conds.push(eq(submissions.organizationId, by.organizationId));
  else if (by.userId) conds.push(eq(submissions.submitterUserId, by.userId), sql`${submissions.organizationId} is null`);
  else if (by.guestEmail) conds.push(eq(submissions.submitterType, "guest"), eq(sql`lower(${submissions.contactEmail})`, by.guestEmail.toLowerCase()));
  else return 0;
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(submissions).where(and(...conds));
  return row?.n ?? 0;
}

export function kindOf(contentType: string, filename: string): "image" | "video" | "document" | null {
  const ct = contentType.toLowerCase();
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  if (["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"].includes(ct) || ["jpg", "jpeg", "png", "webp", "gif", "heic"].includes(ext))
    return "image";
  if (["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"].includes(ct) || ["mp4", "mov", "webm", "m4v"].includes(ext)) return "video";
  if (
    [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
      "application/rtf",
    ].includes(ct) ||
    ["pdf", "doc", "docx", "txt", "rtf"].includes(ext)
  )
    return "document";
  return null;
}

export const ACCEPT_ATTR =
  ".jpg,.jpeg,.png,.webp,.gif,.heic,.mp4,.mov,.webm,.m4v,.pdf,.doc,.docx,.txt,.rtf";

export const mb = (n: number) => n * 1024 * 1024;
