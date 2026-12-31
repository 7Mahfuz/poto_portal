import { and, eq, gte, sql, inArray } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db";
import {
  submissions,
  submissionFiles,
  submissionLinks,
  statusEvents,
  memberships,
  comments,
  users,
  type Submission,
  type User,
} from "@/db/schema";
import { resolveContext, submissionsThisMonth, LimitError, kindOf, mb, type SubmitContext } from "./limits";
import { parseCloudLink, checkCloudLink } from "./cloudlinks";
import { trackingCode, randomToken, sha256, safeEqual } from "./tokens";
import { createUploadTicket, providerFor, storageKeyFor, verifyUpload, deleteStored, type CloudinaryUploadResult } from "./storage";
import { SUBMITTER_EDITABLE, SUBMITTABLE, WITHDRAWABLE } from "./workflow";
import { audit } from "./audit";
import { sendEmail, portalUrl } from "./notify";
import { env } from "./env";
import { STATUS_LABEL, type SubmissionStatus } from "./constants";

export class PortalError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

// ---------------- Access ----------------

export type Access = {
  submission: Submission;
  canView: boolean;
  canEdit: boolean; // content + files
  isStaff: boolean;
  viaGuestToken: boolean;
};

export async function getAccess(db: DB, id: string, user: User | null, guestToken?: string | null): Promise<Access> {
  const submission = await db.query.submissions.findFirst({ where: eq(submissions.id, id) });
  if (!submission) throw new PortalError("Submission not found.", 404);
  const staff = !!user && (user.role === "admin" || user.role === "editor");
  let owner = !!user && submission.submitterUserId === user.id;
  let orgManager = false;
  if (user && submission.organizationId && !owner) {
    const m = await db.query.memberships.findFirst({
      where: and(eq(memberships.organizationId, submission.organizationId), eq(memberships.userId, user.id)),
    });
    if (m) {
      owner = true; // every representative can see the organization's submissions
      orgManager = m.role === "owner" || m.role === "admin";
    }
  }
  const viaGuestToken =
    !!guestToken && !!submission.guestTokenHash && safeEqual(sha256(guestToken), submission.guestTokenHash);
  const canView = staff || owner || viaGuestToken;
  const isAuthor = (!!user && submission.submitterUserId === user.id) || orgManager || viaGuestToken;
  const editable = SUBMITTER_EDITABLE.includes(submission.status as SubmissionStatus);
  return { submission, canView, canEdit: isAuthor && editable, isStaff: staff, viaGuestToken };
}

export async function requireEditable(db: DB, id: string, user: User | null, guestToken?: string | null) {
  const a = await getAccess(db, id, user, guestToken);
  if (!a.canView) throw new PortalError("You do not have access to this submission.", 403);
  if (!a.canEdit) throw new PortalError("This submission can no longer be edited.", 409);
  return a;
}

/** Limits that apply to an existing submission (re-resolved, so admin changes apply immediately). */
export async function contextFor(db: DB, s: Submission, user: User | null): Promise<SubmitContext> {
  if (s.submitterType === "guest" || !s.submitterUserId) return resolveContext(db, null, null);
  const author = user && user.id === s.submitterUserId ? user : await db.query.users.findFirst({ where: eq(users.id, s.submitterUserId) });
  return resolveContext(db, author ?? null, s.organizationId);
}

// ---------------- Draft create / update ----------------

const linkSchema = z.object({ url: z.string().max(2000), label: z.string().max(200).optional().nullable() });

export const draftSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  organizationId: z.string().uuid().optional().nullable(),
  title: z.string().trim().max(200).default(""),
  subtitle: z.string().trim().max(300).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  summary: z.string().trim().max(600).default(""),
  body: z.string().max(30000).default(""),
  contactName: z.string().trim().max(120).default(""),
  contactEmail: z.string().trim().max(200).default(""),
  contactPhone: z.string().trim().max(40).optional().nullable(),
  contactOrganization: z.string().trim().max(200).optional().nullable(),
  embargoAt: z.string().optional().nullable(),
  links: z.array(linkSchema).max(50).default([]),
  turnstileToken: z.string().optional().nullable(),
});
export type DraftInput = z.infer<typeof draftSchema>;

export async function saveDraft(
  db: DB,
  input: DraftInput,
  user: User | null,
  meta: { ipHash: string; guestToken?: string | null },
): Promise<{ submission: Submission; guestToken?: string; ctx: SubmitContext }> {
  let existing: Submission | null = null;
  if (input.id) existing = (await requireEditable(db, input.id, user, meta.guestToken)).submission;

  // Partners submit on behalf of an organization; the org is fixed once the draft exists.
  const orgId = existing ? existing.organizationId : input.organizationId ?? null;
  const authorUser = existing && existing.submitterUserId && user?.id !== existing.submitterUserId ? await db.query.users.findFirst({ where: eq(users.id, existing.submitterUserId) }) : user;
  const ctx = await resolveContext(db, existing?.submitterType === "guest" ? null : authorUser ?? null, orgId);

  // Links
  const links: { url: string; provider: string; label: string | null }[] = [];
  for (const l of input.links.filter((l) => l.url.trim() !== "")) {
    const parsed = parseCloudLink(l.url);
    if ("error" in parsed) throw new PortalError(`${parsed.error} (${l.url.slice(0, 80)})`);
    links.push({ url: parsed.url, provider: parsed.provider, label: l.label?.trim() || null });
  }
  if (links.length && !ctx.limits.cloudLinksAllowed) throw new PortalError("Cloud links are not enabled for your account.");
  if (links.length > ctx.limits.maxCloudLinks) throw new PortalError(`You can add up to ${ctx.limits.maxCloudLinks} cloud links.`);

  const embargoAt = input.embargoAt ? new Date(input.embargoAt) : null;
  if (embargoAt && Number.isNaN(embargoAt.getTime())) throw new PortalError("Invalid embargo date.");

  const values = {
    title: input.title,
    subtitle: input.subtitle || null,
    category: input.category || null,
    summary: input.summary,
    body: input.body,
    contactName: input.contactName || authorUser?.name || "",
    contactEmail: (input.contactEmail || authorUser?.email || "").toLowerCase(),
    contactPhone: input.contactPhone || null,
    contactOrganization: input.contactOrganization || null,
    embargoAt,
    updatedAt: new Date(),
  };

  let submission: Submission;
  let guestToken: string | undefined;
  if (existing) {
    [submission] = await db
      .update(submissions)
      .set({ ...values, tierId: ctx.tierId, priority: ctx.priority })
      .where(eq(submissions.id, existing.id))
      .returning();
  } else {
    if (!user) {
      const since = new Date(Date.now() - 3600_000);
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(submissions)
        .where(and(eq(submissions.ipHash, meta.ipHash), gte(submissions.createdAt, since)));
      if (n >= env.guestSubmissionsPerHourPerIp)
        throw new PortalError("Too many submissions from your network in the last hour. Please try again later.", 429);
      guestToken = randomToken();
    }
    [submission] = await db
      .insert(submissions)
      .values({
        ...values,
        code: trackingCode(),
        status: "draft",
        submitterType: ctx.submitterType,
        submitterUserId: user?.id ?? null,
        organizationId: ctx.organizationId,
        tierId: ctx.tierId,
        priority: ctx.priority,
        guestTokenHash: guestToken ? sha256(guestToken) : null,
        ipHash: meta.ipHash,
      })
      .returning();
  }

  // Replace links, keeping check results for unchanged URLs.
  const old = await db.query.submissionLinks.findMany({ where: eq(submissionLinks.submissionId, submission.id) });
  await db.delete(submissionLinks).where(eq(submissionLinks.submissionId, submission.id));
  if (links.length) {
    await db.insert(submissionLinks).values(
      links.map((l) => {
        const prev = old.find((o) => o.url === l.url);
        return { ...l, submissionId: submission.id, checkStatus: prev?.checkStatus ?? "unchecked", checkedAt: prev?.checkedAt ?? null };
      }),
    );
  }

  return { submission, guestToken, ctx };
}

// ---------------- Files ----------------

export const fileRequestSchema = z.object({
  name: z.string().min(1).max(255),
  size: z.number().int().positive(),
  type: z.string().max(150).default("application/octet-stream"),
  caption: z.string().max(300).optional().nullable(),
});

export async function requestUpload(db: DB, submissionId: string, user: User | null, guestToken: string | null, req: z.infer<typeof fileRequestSchema>) {
  const { submission } = await requireEditable(db, submissionId, user, guestToken);
  const ctx = await contextFor(db, submission, user);
  const L = ctx.limits;
  const kind = kindOf(req.type, req.name);
  if (!kind) throw new LimitError("This file type is not accepted. Use JPG, PNG, WebP, MP4, MOV, PDF or Word files.");
  if (kind === "image" && !L.allowImages) throw new LimitError("Image uploads are not enabled for your account.");
  if (kind === "video" && !L.allowVideos)
    throw new LimitError("Video uploads are available to verified partners. Please share videos with a Google Drive, OneDrive or Dropbox link.");
  if (kind === "document" && !L.allowDocuments) throw new LimitError("Document uploads are not enabled for your account.");
  if (req.size > mb(L.maxFileMb))
    throw new LimitError(`"${req.name}" is larger than your ${L.maxFileMb} MB per-file limit. Share large files with a cloud link instead.`);

  const existing = await db.query.submissionFiles.findMany({ where: eq(submissionFiles.submissionId, submission.id) });
  if (existing.length >= L.maxFilesPerSubmission) throw new LimitError(`You can upload up to ${L.maxFilesPerSubmission} files per submission.`);
  const total = existing.reduce((a, f) => a + f.sizeBytes, 0);
  if (total + req.size > mb(L.maxTotalMbPerSubmission))
    throw new LimitError(`This would exceed your ${L.maxTotalMbPerSubmission} MB total per submission. Share large files with a cloud link instead.`);

  const provider = providerFor(kind);
  const fileId = crypto.randomUUID();
  const key = storageKeyFor(submission.code, fileId, req.name);
  const [file] = await db
    .insert(submissionFiles)
    .values({
      id: fileId,
      submissionId: submission.id,
      kind,
      provider,
      storageKey: key,
      filename: req.name,
      contentType: req.type,
      sizeBytes: req.size,
      caption: req.caption ?? null,
    })
    .returning();
  const ticket = await createUploadTicket({ provider, kind, key, contentType: req.type, maxBytes: mb(L.maxFileMb) });
  return { file, ticket };
}

export async function completeUpload(db: DB, fileId: string, user: User | null, guestToken: string | null, cloudinary?: CloudinaryUploadResult) {
  const f = await db.query.submissionFiles.findFirst({ where: eq(submissionFiles.id, fileId) });
  if (!f) throw new PortalError("File not found.", 404);
  const { submission } = await requireEditable(db, f.submissionId, user, guestToken);
  const ctx = await contextFor(db, submission, user);
  let verified: Awaited<ReturnType<typeof verifyUpload>>;
  try {
    verified = await verifyUpload(f, cloudinary);
  } catch (err) {
    await db.delete(submissionFiles).where(eq(submissionFiles.id, f.id));
    throw new PortalError(`Upload could not be verified: ${err instanceof Error ? err.message : "unknown error"}`);
  }
  if (verified.sizeBytes > mb(ctx.limits.maxFileMb)) {
    await deleteStored({ ...f, storageKey: verified.storageKey ?? f.storageKey, deliveryUrl: verified.deliveryUrl ?? f.deliveryUrl });
    await db.delete(submissionFiles).where(eq(submissionFiles.id, f.id));
    throw new LimitError(`The uploaded file is larger than your ${ctx.limits.maxFileMb} MB limit and was removed.`);
  }
  const [updated] = await db
    .update(submissionFiles)
    .set({
      status: "uploaded",
      sizeBytes: verified.sizeBytes,
      storageKey: verified.storageKey ?? f.storageKey,
      deliveryUrl: verified.deliveryUrl ?? f.deliveryUrl,
    })
    .where(eq(submissionFiles.id, f.id))
    .returning();
  return updated;
}

export async function removeFile(db: DB, fileId: string, user: User | null, guestToken: string | null) {
  const f = await db.query.submissionFiles.findFirst({ where: eq(submissionFiles.id, fileId) });
  if (!f) return;
  await requireEditable(db, f.submissionId, user, guestToken);
  await deleteStored(f);
  await db.delete(submissionFiles).where(eq(submissionFiles.id, f.id));
}

// ---------------- Submit / withdraw ----------------

const submitCheck = z.object({
  title: z.string().trim().min(5, "Add a headline (at least 5 characters)."),
  summary: z.string().trim().min(20, "Add a short summary (at least 20 characters)."),
  body: z.string().trim().min(50, "The press release text is too short (at least 50 characters)."),
  contactName: z.string().trim().min(2, "Add a contact name."),
  contactEmail: z.string().trim().email("Add a valid contact email."),
});

export async function submitForReview(db: DB, id: string, user: User | null, guestToken: string | null) {
  const a = await getAccess(db, id, user, guestToken);
  if (!a.canView || (!a.canEdit && !a.isStaff)) throw new PortalError("You cannot submit this.", 403);
  const s = a.submission;
  if (!SUBMITTABLE.includes(s.status as SubmissionStatus)) throw new PortalError("This submission has already been sent.", 409);

  const parsed = submitCheck.safeParse(s);
  if (!parsed.success) throw new PortalError(parsed.error.issues[0]?.message ?? "Please complete the form.");

  const pending = await db.query.submissionFiles.findMany({
    where: and(eq(submissionFiles.submissionId, s.id), eq(submissionFiles.status, "pending")),
  });
  if (pending.length) {
    // Abandoned uploads: drop them so the editor never sees broken files.
    await db.delete(submissionFiles).where(inArray(submissionFiles.id, pending.map((p) => p.id)));
  }

  const ctx = await contextFor(db, s, user);
  if (s.status === "draft") {
    const used = await submissionsThisMonth(
      db,
      ctx.organizationId
        ? { organizationId: ctx.organizationId }
        : s.submitterUserId
          ? { userId: s.submitterUserId }
          : { guestEmail: s.contactEmail },
      s.id,
    );
    if (used >= ctx.limits.submissionsPerMonth)
      throw new LimitError(
        `You have reached your limit of ${ctx.limits.submissionsPerMonth} submissions this month. Contact editor@potomac24.com if you need more.`,
      );
  }

  // Check cloud links in parallel (best effort, time-boxed).
  const links = await db.query.submissionLinks.findMany({ where: eq(submissionLinks.submissionId, s.id) });
  await Promise.all(
    links
      .filter((l) => l.checkStatus === "unchecked")
      .map(async (l) => {
        const status = await checkCloudLink(l.url);
        await db.update(submissionLinks).set({ checkStatus: status, checkedAt: new Date() }).where(eq(submissionLinks.id, l.id));
      }),
  );

  const resubmission = s.status === "changes_requested";
  const [updated] = await db
    .update(submissions)
    .set({ status: "submitted", submittedAt: resubmission ? s.submittedAt : new Date(), updatedAt: new Date(), tierId: ctx.tierId, priority: ctx.priority })
    .where(eq(submissions.id, s.id))
    .returning();
  const actor = user ? `${user.name} <${user.email}>` : `${s.contactName} <${s.contactEmail}> (guest)`;
  await db.insert(statusEvents).values({
    submissionId: s.id,
    fromStatus: s.status,
    toStatus: "submitted",
    actorUserId: user?.id ?? null,
    actorLabel: actor,
    note: resubmission ? "Resubmitted with changes" : null,
  });
  await audit(db, user ?? { label: actor }, resubmission ? "submission.resubmitted" : "submission.submitted", "submission", s.id, {
    code: s.code,
    tier: ctx.tierId,
    organization: ctx.organizationName,
  });

  const track = user ? portalUrl(`/submissions/${s.id}`) : null;
  await sendEmail(
    db,
    s.contactEmail,
    `${resubmission ? "Resubmitted" : "Received"}: ${s.title} (${s.code})`,
    `Hello ${s.contactName},\n\nThanks for your submission to Potomac24. Every submission is screened and reviewed by our editors before publication${ctx.limits.priorityReview ? " (your organization has priority review)" : ""}.\n\nTracking code: ${s.code}\n${track ? `Status: ${track}\n` : "Use the private link you received when you submitted to check the status.\n"}\n— Potomac24 Editorial`,
    s.id,
  );
  await sendEmail(
    db,
    env.email.editorialInbox,
    `New ${ctx.submitterType} submission${ctx.limits.priorityReview ? " [PRIORITY]" : ""}: ${s.title}`,
    `${actor}${ctx.organizationName ? ` on behalf of ${ctx.organizationName}` : ""} submitted "${s.title}" (${s.code}).\n\nReview: ${portalUrl(`/admin/submissions/${s.id}`)}`,
    s.id,
  );
  return updated;
}

export async function withdraw(db: DB, id: string, user: User | null, guestToken: string | null) {
  const a = await getAccess(db, id, user, guestToken);
  const isAuthor = a.viaGuestToken || (!!user && (a.submission.submitterUserId === user.id || (a.canView && !a.isStaff)));
  if (!isAuthor) throw new PortalError("You cannot withdraw this submission.", 403);
  if (!WITHDRAWABLE.includes(a.submission.status as SubmissionStatus)) throw new PortalError("This submission can no longer be withdrawn.", 409);
  await db.update(submissions).set({ status: "withdrawn", updatedAt: new Date() }).where(eq(submissions.id, id));
  const actor = user ? `${user.name} <${user.email}>` : `${a.submission.contactName} (guest)`;
  await db.insert(statusEvents).values({ submissionId: id, fromStatus: a.submission.status, toStatus: "withdrawn", actorUserId: user?.id ?? null, actorLabel: actor });
  await audit(db, user ?? { label: actor }, "submission.withdrawn", "submission", id, { code: a.submission.code });
}

export async function addSubmitterMessage(db: DB, id: string, user: User | null, guestToken: string | null, body: string) {
  const a = await getAccess(db, id, user, guestToken);
  if (!a.canView) throw new PortalError("No access.", 403);
  const text = body.trim();
  if (!text) throw new PortalError("Write a message first.");
  if (text.length > 4000) throw new PortalError("Message is too long.");
  await db.insert(comments).values({
    submissionId: id,
    authorUserId: user?.id ?? null,
    authorLabel: user?.name ?? `${a.submission.contactName} (guest)`,
    fromStaff: false,
    visibility: "submitter",
    body: text,
  });
  await sendEmail(db, env.email.editorialInbox, `Message on ${a.submission.code}: ${a.submission.title}`, `${user?.name ?? a.submission.contactName} wrote:\n\n${text}\n\n${portalUrl(`/admin/submissions/${id}`)}`, id);
}

export const statusLabel = (s: string) => STATUS_LABEL[s as SubmissionStatus] ?? s;
