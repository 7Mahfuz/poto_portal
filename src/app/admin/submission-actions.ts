"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { comments, organizations, statusEvents, submissionFiles, submissionLinks, submissions } from "@/db/schema";
import { requireStaff, actorLabel } from "@/lib/auth";
import { canStaffMove } from "@/lib/workflow";
import { audit } from "@/lib/audit";
import { sendEmail, portalUrl } from "@/lib/notify";
import { pushToWordPress } from "@/lib/wordpress";
import { checkCloudLink } from "@/lib/cloudlinks";
import { STATUS_LABEL, CATEGORIES, type SubmissionStatus } from "@/lib/constants";

const back = (id: string, msg: string, tone: "flash" | "error" = "flash"): never =>
  redirect(`/admin/submissions/${id}?${tone}=${encodeURIComponent(msg)}`);

async function load(id: string) {
  const user = await requireStaff();
  const db = await getDb();
  const s = await db.query.submissions.findFirst({ where: eq(submissions.id, id) });
  if (!s) redirect("/admin/queue");
  return { user, db, s };
}

function statusLink(s: { id: string; submitterUserId: string | null }) {
  return s.submitterUserId ? portalUrl(`/submissions/${s.id}`) : "your private tracking link (from your confirmation email)";
}

export async function changeStatusAction(form: FormData) {
  const id = String(form.get("id"));
  const to = String(form.get("to")) as SubmissionStatus;
  const message = String(form.get("message") ?? "").trim();
  const { user, db, s } = await load(id);
  if (!canStaffMove(s.status, to)) back(id, `Cannot move from ${STATUS_LABEL[s.status as SubmissionStatus]} to ${STATUS_LABEL[to]}.`, "error");
  if ((to === "changes_requested" || to === "rejected") && !message) back(id, "Write a message to the submitter explaining what is needed.", "error");

  await db
    .update(submissions)
    .set({
      status: to,
      updatedAt: new Date(),
      decidedAt: ["approved", "rejected"].includes(to) ? new Date() : s.decidedAt,
      assignedEditorId: s.assignedEditorId ?? user.id,
    })
    .where(eq(submissions.id, id));
  await db.insert(statusEvents).values({ submissionId: id, fromStatus: s.status, toStatus: to, actorUserId: user.id, actorLabel: actorLabel(user) });
  if (message) {
    await db.insert(comments).values({ submissionId: id, authorUserId: user.id, authorLabel: user.name, fromStaff: true, visibility: "submitter", body: message });
  }
  await audit(db, user, `submission.${to}`, "submission", id, { code: s.code, from: s.status });

  if (to !== "in_review" || message) {
    await sendEmail(
      db,
      s.contactEmail,
      `${STATUS_LABEL[to]}: ${s.title} (${s.code})`,
      `Hello ${s.contactName},\n\nThe status of your Potomac24 submission "${s.title}" is now: ${STATUS_LABEL[to]}.\n${message ? `\nMessage from the editors:\n${message}\n` : ""}\nView it: ${statusLink(s)}\n\n— Potomac24 Editorial`,
      id,
    );
  }
  back(id, `Status changed to ${STATUS_LABEL[to]}.`);
}

export async function commentAction(form: FormData) {
  const id = String(form.get("id"));
  const body = String(form.get("body") ?? "").trim();
  const visibility = form.get("visibility") === "submitter" ? "submitter" : "internal";
  const { user, db, s } = await load(id);
  if (!body) back(id, "Write a message first.", "error");
  await db.insert(comments).values({ submissionId: id, authorUserId: user.id, authorLabel: user.name, fromStaff: true, visibility, body });
  await audit(db, user, visibility === "internal" ? "submission.note_added" : "submission.message_sent", "submission", id, { code: s.code });
  if (visibility === "submitter") {
    await sendEmail(db, s.contactEmail, `Message about your submission: ${s.title} (${s.code})`, `Hello ${s.contactName},\n\n${body}\n\nReply here: ${statusLink(s)}\n\n— ${user.name}, Potomac24 Editorial`, id);
  }
  back(id, visibility === "internal" ? "Internal note added." : "Message sent to the submitter.");
}

export async function assignAction(form: FormData) {
  const id = String(form.get("id"));
  const { user, db, s } = await load(id);
  const unassign = form.get("unassign") === "1";
  await db.update(submissions).set({ assignedEditorId: unassign ? null : user.id }).where(eq(submissions.id, id));
  await audit(db, user, unassign ? "submission.unassigned" : "submission.assigned", "submission", id, { code: s.code });
  back(id, unassign ? "Unassigned." : "Assigned to you.");
}

const editSchema = z.object({
  title: z.string().trim().min(5).max(200),
  subtitle: z.string().trim().max(300),
  category: z.string().trim().max(80),
  summary: z.string().trim().max(600),
  body: z.string().min(1).max(30000),
});

export async function editContentAction(form: FormData) {
  const id = String(form.get("id"));
  const { user, db, s } = await load(id);
  const parsed = editSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(id, parsed.error!.issues[0]?.message ?? "Invalid input", "error");
  const d = parsed.data!;
  if (d.category && !CATEGORIES.includes(d.category)) back(id, "Unknown category", "error");
  await db
    .update(submissions)
    .set({ title: d.title, subtitle: d.subtitle || null, category: d.category || null, summary: d.summary, body: d.body, updatedAt: new Date() })
    .where(eq(submissions.id, id));
  await audit(db, user, "submission.edited_by_editor", "submission", id, {
    code: s.code,
    changed: (Object.keys(d) as (keyof typeof d)[]).filter((k) => (s[k] ?? "") !== d[k]),
  });
  back(id, "Edits saved.");
}

export async function publishAction(form: FormData) {
  const id = String(form.get("id"));
  const { user, db, s } = await load(id);
  if (s.status !== "approved") back(id, "Approve the submission before publishing.", "error");
  const [files, links, org] = await Promise.all([
    db.query.submissionFiles.findMany({ where: eq(submissionFiles.submissionId, id) }),
    db.query.submissionLinks.findMany({ where: eq(submissionLinks.submissionId, id) }),
    s.organizationId ? db.query.organizations.findFirst({ where: eq(organizations.id, s.organizationId) }) : null,
  ]);
  let wp: Awaited<ReturnType<typeof pushToWordPress>>;
  try {
    wp = await pushToWordPress(s, files, links, org ?? null);
  } catch (err) {
    return back(id, `WordPress error: ${err instanceof Error ? err.message : "unknown"}`, "error");
  }
  await db
    .update(submissions)
    .set({ status: "published", publishedAt: new Date(), updatedAt: new Date(), wpPostId: wp.id, wpEditUrl: wp.editUrl || null, wpSimulated: wp.simulated })
    .where(eq(submissions.id, id));
  await db.insert(statusEvents).values({
    submissionId: id,
    fromStatus: s.status,
    toStatus: "published",
    actorUserId: user.id,
    actorLabel: actorLabel(user),
    note: wp.simulated ? "WordPress not connected (demo)" : `WordPress post #${wp.id}`,
  });
  await audit(db, user, "submission.published", "submission", id, { code: s.code, wpPostId: wp.id, simulated: wp.simulated });
  await sendEmail(db, s.contactEmail, `Published: ${s.title}`, `Hello ${s.contactName},\n\nYour submission "${s.title}" (${s.code}) has been accepted for publication on Potomac24. Thank you!\n\n— Potomac24 Editorial`, id);
  back(id, wp.simulated ? `Marked published. WordPress is not connected in this demo, so post #${wp.id} is simulated.` : `Sent to WordPress as post #${wp.id}.`);
}

export async function recheckLinksAction(form: FormData) {
  const id = String(form.get("id"));
  const { user, db } = await load(id);
  const links = await db.query.submissionLinks.findMany({ where: eq(submissionLinks.submissionId, id) });
  await Promise.all(
    links.map(async (l) => db.update(submissionLinks).set({ checkStatus: await checkCloudLink(l.url), checkedAt: new Date() }).where(eq(submissionLinks.id, l.id))),
  );
  await audit(db, user, "submission.links_checked", "submission", id);
  back(id, "Links re-checked.");
}
