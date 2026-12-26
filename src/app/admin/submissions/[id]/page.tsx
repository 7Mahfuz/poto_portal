import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { BadgeCheck, Download, ExternalLink, File as FileIcon, Link as LinkIcon, Lock, Mail, Phone, Globe } from "lucide-react";
import { getDb } from "@/db";
import { comments, organizations, statusEvents, submissionFiles, submissionLinks, submissions, users } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { contextFor } from "@/lib/submissions";
import { fileUrl, thumbUrl } from "@/lib/storage";
import { STAFF_TRANSITIONS } from "@/lib/workflow";
import { CATEGORIES, ORG_TYPES, STATUS_LABEL, type SubmissionStatus } from "@/lib/constants";
import { PROVIDER_LABEL, type CloudProvider } from "@/lib/cloudlinks";
import { formatBytes, formatDate, timeAgo } from "@/lib/format";
import { integrations } from "@/lib/env";
import { Flash, StatusBadge, TypeBadge } from "@/components/ui";
import { changeStatusAction, commentAction, assignAction, editContentAction, publishAction, recheckLinksAction } from "../../submission-actions";

const LINK_STATUS: Record<string, [string, string]> = {
  reachable: ["Opens publicly", "bg-emerald-50 text-emerald-800"],
  requires_sign_in: ["Needs sign-in", "bg-amber-50 text-amber-800"],
  unreachable: ["Not reachable", "bg-rose-50 text-rose-800"],
  unchecked: ["Not checked", "bg-slate-100 text-slate-600"],
};

const ACTION_STYLE: Partial<Record<SubmissionStatus, { label: string; cls: string; needsMessage?: boolean }>> = {
  in_review: { label: "Start review", cls: "btn-secondary" },
  changes_requested: { label: "Request changes", cls: "btn-secondary", needsMessage: true },
  approved: { label: "Approve", cls: "btn bg-emerald-600 text-white hover:brightness-90" },
  rejected: { label: "Decline", cls: "btn-danger", needsMessage: true },
};

export default async function ReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ flash?: string; error?: string; edit?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireStaff();
  const db = await getDb();
  const s = await db.query.submissions.findFirst({ where: eq(submissions.id, id) });
  if (!s) notFound();
  const [files, links, events, thread, org, author, editor] = await Promise.all([
    db.query.submissionFiles.findMany({ where: eq(submissionFiles.submissionId, id) }),
    db.query.submissionLinks.findMany({ where: eq(submissionLinks.submissionId, id) }),
    db.query.statusEvents.findMany({ where: eq(statusEvents.submissionId, id), orderBy: asc(statusEvents.createdAt) }),
    db.query.comments.findMany({ where: eq(comments.submissionId, id), orderBy: asc(comments.createdAt) }),
    s.organizationId ? db.query.organizations.findFirst({ where: eq(organizations.id, s.organizationId) }) : null,
    s.submitterUserId ? db.query.users.findFirst({ where: eq(users.id, s.submitterUserId) }) : null,
    s.assignedEditorId ? db.query.users.findFirst({ where: eq(users.id, s.assignedEditorId) }) : null,
  ]);
  const ctx = await contextFor(db, s, author ?? null);
  const uploaded = files.filter((f) => f.status === "uploaded");
  const media = await Promise.all(uploaded.map(async (f) => ({ f, url: await fileUrl(f), dl: await fileUrl(f, { download: true }), thumb: f.kind === "image" ? await thumbUrl(f) : null })));
  const status = s.status as SubmissionStatus;
  const moves = STAFF_TRANSITIONS[status].filter((t) => t !== "published");
  const editing = sp.edit === "1";

  return (
    <div>
      <Flash message={sp.flash} />
      <Flash message={sp.error} tone="error" />
      <div className="mb-6 flex flex-wrap items-center gap-3 text-sm text-muted">
        <Link href="/admin/queue" className="hover:text-ink">← Queue</Link>
        <span className="font-mono">{s.code}</span>
        <StatusBadge status={s.status} />
        <TypeBadge type={s.submitterType} priority={s.priority} />
        <span>submitted {timeAgo(s.submittedAt)}</span>
      </div>

      {/* Decision bar */}
      <div className="card mb-6 flex flex-wrap items-start gap-3 p-4">
        {moves.map((to) => {
          const a = ACTION_STYLE[to] ?? { label: STATUS_LABEL[to], cls: "btn-secondary" };
          return a.needsMessage || to === "approved" ? (
            <details key={to} className="group">
              <summary className={`${a.cls} cursor-pointer list-none`}>{a.label}</summary>
              <form action={changeStatusAction} className="mt-3 w-[min(520px,85vw)] space-y-2 rounded-lg border border-line bg-surface p-4 shadow-lg">
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="to" value={to} />
                <label className="label" htmlFor={`m-${to}`}>{a.needsMessage ? "Message to the submitter (required)" : "Optional message to the submitter"}</label>
                <textarea id={`m-${to}`} name="message" className="input min-h-24" required={a.needsMessage}
                  defaultValue={to === "changes_requested" ? "Thanks for your submission. Before we can publish it, could you please:\n\n- " : to === "rejected" ? "Thank you for thinking of Potomac24. We are not able to publish this submission because " : ""} />
                <button className={a.cls}>Confirm: {a.label}</button>
              </form>
            </details>
          ) : (
            <form key={to} action={changeStatusAction}>
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="to" value={to} />
              <button className={a.cls}>{a.label}</button>
            </form>
          );
        })}
        {status === "approved" && (
          <form action={publishAction}>
            <input type="hidden" name="id" value={s.id} />
            <button className="btn-primary">{integrations.wordpress() ? "Send to WordPress" : "Publish (WordPress demo)"}</button>
          </form>
        )}
        {moves.length === 0 && status !== "approved" && <p className="py-2 text-sm text-muted">No further editorial actions for a {STATUS_LABEL[status].toLowerCase()} submission.</p>}
        <div className="ml-auto flex items-center gap-2">
          {!editing && !["published", "withdrawn"].includes(status) && <Link href={`?edit=1`} className="btn-ghost">Edit text</Link>}
          <form action={assignAction}>
            <input type="hidden" name="id" value={s.id} />
            {s.assignedEditorId === me.id ? (
              <button className="btn-ghost" name="unassign" value="1">Unassign me</button>
            ) : (
              <button className="btn-ghost">{editor ? `Take over from ${editor.name.split(" ")[0]}` : "Assign to me"}</button>
            )}
          </form>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {editing ? (
            <form action={editContentAction} className="card space-y-4 p-6">
              <input type="hidden" name="id" value={s.id} />
              <p className="kicker">Editor edit</p>
              <input name="title" className="input text-lg font-semibold" defaultValue={s.title} required />
              <input name="subtitle" className="input" defaultValue={s.subtitle ?? ""} placeholder="Subheadline" />
              <select name="category" className="input" defaultValue={s.category ?? ""}>
                <option value="">No category</option>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              <textarea name="summary" className="input min-h-20" defaultValue={s.summary} />
              <textarea name="body" className="input min-h-96 font-serif text-[15px] leading-7" defaultValue={s.body} />
              <div className="flex gap-2">
                <button className="btn-primary">Save edits</button>
                <Link href={`/admin/submissions/${s.id}`} className="btn-secondary">Cancel</Link>
              </div>
            </form>
          ) : (
            <article className="card p-8">
              {s.category && <p className="kicker mb-3 text-brand-red">{s.category}</p>}
              <h1 className="font-serif text-3xl font-bold leading-tight">{s.title}</h1>
              {s.subtitle && <p className="mt-2 font-serif text-lg text-muted">{s.subtitle}</p>}
              {s.summary && <p className="mt-5 border-l-2 border-navy pl-4 leading-relaxed text-ink/80">{s.summary}</p>}
              {s.embargoAt && <p className="mt-4 inline-block rounded bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-900">Embargo: {formatDate(s.embargoAt, true)} ET</p>}
              <div className="prose-body mt-6 font-serif text-[16.5px]">
                {s.body.split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
              </div>
            </article>
          )}

          <section className="card p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Uploaded media <span className="font-normal text-muted">({uploaded.length} · {formatBytes(uploaded.reduce((a, f) => a + f.sizeBytes, 0))})</span></h2>
            </div>
            {uploaded.length === 0 && <p className="text-sm text-muted">No direct uploads.</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              {media.map(({ f, url, dl, thumb }) => (
                <div key={f.id} className="overflow-hidden rounded-lg border border-line">
                  {f.kind === "image" && thumb && (
                    <a href={url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={thumb} alt={f.filename} className="aspect-[3/2] w-full bg-paper object-cover" />
                    </a>
                  )}
                  {f.kind === "video" && <video src={url} controls preload="metadata" className="aspect-video w-full bg-black" />}
                  {f.kind === "document" && (
                    <div className="flex aspect-[3/2] items-center justify-center bg-paper"><FileIcon className="size-10 text-muted" aria-hidden /></div>
                  )}
                  <div className="flex items-center gap-2 p-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{f.filename}</p>
                      <p className="text-xs text-muted">{formatBytes(f.sizeBytes)} · stored on {f.provider === "r2" ? "Cloudflare R2" : f.provider === "cloudinary" ? "Cloudinary" : "local disk (demo)"}</p>
                    </div>
                    <a href={dl} className="btn-ghost btn-sm" aria-label={`Download ${f.filename}`}><Download className="size-4" aria-hidden /></a>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Cloud links</h2>
              {links.length > 0 && (
                <form action={recheckLinksAction}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="btn-ghost btn-sm">Re-check</button>
                </form>
              )}
            </div>
            {links.length === 0 && <p className="text-sm text-muted">No Google Drive, OneDrive or Dropbox links.</p>}
            <ul className="divide-y divide-line">
              {links.map((l) => {
                const [label, cls] = LINK_STATUS[l.checkStatus] ?? LINK_STATUS.unchecked;
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <LinkIcon className="size-4 text-muted" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <a href={l.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium text-navy hover:underline">
                        {l.label || "Shared folder"} <ExternalLink className="size-3" aria-hidden />
                      </a>
                      <p className="truncate text-xs text-muted">{PROVIDER_LABEL[l.provider as CloudProvider]} · {l.url}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
                  </li>
                );
              })}
            </ul>
            {links.length > 0 && <p className="mt-3 text-xs text-muted">When you publish, copy the files you use into Potomac24 storage. Shared links can stop working when the owner changes them.</p>}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-5 text-sm">
            <p className="kicker mb-3">Submitted by</p>
            {org && (
              <div className="mb-4 rounded-lg bg-navy-50 p-3">
                <p className="flex items-center gap-1.5 font-semibold text-navy">
                  {org.verified && <BadgeCheck className="size-4" aria-hidden />} {org.name}
                </p>
                <p className="text-xs text-muted">{ORG_TYPES[org.type]} · {ctx.tierName}</p>
                <Link href={`/admin/organizations/${org.id}`} className="mt-1 inline-block text-xs font-semibold text-navy hover:underline">Organization profile →</Link>
              </div>
            )}
            <p className="font-semibold">{s.contactName}</p>
            {author?.jobTitle && <p className="text-muted">{author.jobTitle}</p>}
            {s.contactOrganization && <p className="text-muted">{s.contactOrganization}</p>}
            <div className="mt-2 space-y-1">
              <a className="flex items-center gap-2 text-navy hover:underline" href={`mailto:${s.contactEmail}`}><Mail className="size-3.5" aria-hidden /> {s.contactEmail}</a>
              {s.contactPhone && <p className="flex items-center gap-2 text-muted"><Phone className="size-3.5" aria-hidden /> {s.contactPhone}</p>}
              {org?.website && <p className="flex items-center gap-2 text-muted"><Globe className="size-3.5" aria-hidden /> {org.website}</p>}
            </div>
            <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
              {s.submitterType === "guest" ? "Guest (no account)" : author ? <>Account: <Link className="text-navy hover:underline" href={`/admin/users/${author.id}`}>{author.email}</Link></> : null}
              {" · "}Assigned: {editor?.name ?? "nobody"}
            </p>
          </section>

          {(status === "published" || s.wpPostId) && (
            <section className="card p-5 text-sm">
              <p className="kicker mb-2">WordPress</p>
              {s.wpSimulated ? (
                <p className="text-muted">Simulated post #{s.wpPostId}. Connect WordPress (Integrations) to create real draft posts.</p>
              ) : (
                <p>Post #{s.wpPostId} · <a className="font-semibold text-navy hover:underline" href={s.wpEditUrl ?? "#"} target="_blank" rel="noreferrer">Open in WordPress</a></p>
              )}
            </section>
          )}

          <section className="card p-5">
            <p className="kicker mb-3">Conversation</p>
            <ul className="space-y-3">
              {thread.length === 0 && <li className="text-sm text-muted">No messages yet.</li>}
              {thread.map((c) => (
                <li key={c.id} className={`rounded-lg p-3 text-sm ${c.visibility === "internal" ? "border border-dashed border-amber-300 bg-amber-50/60" : c.fromStaff ? "bg-navy-50" : "bg-paper"}`}>
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
                    {c.visibility === "internal" && <Lock className="size-3" aria-hidden />}
                    {c.authorLabel} {c.visibility === "internal" ? "· internal note" : c.fromStaff ? "· to submitter" : "· submitter"} · {timeAgo(c.createdAt)}
                  </p>
                  <p className="whitespace-pre-wrap leading-relaxed">{c.body}</p>
                </li>
              ))}
            </ul>
            <form action={commentAction} className="mt-4 space-y-2">
              <input type="hidden" name="id" value={s.id} />
              <textarea name="body" className="input min-h-20" placeholder="Write a note or a message…" required />
              <div className="flex items-center gap-2">
                <select name="visibility" className="input w-auto py-1.5 text-xs" defaultValue="internal">
                  <option value="internal">Internal note (editors only)</option>
                  <option value="submitter">Message to submitter (emailed)</option>
                </select>
                <button className="btn-secondary btn-sm">Add</button>
              </div>
            </form>
          </section>

          <section className="card p-5">
            <p className="kicker mb-3">Timeline</p>
            <ol className="space-y-2.5 text-sm">
              {events.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" aria-hidden />
                  <div>
                    <p><strong>{STATUS_LABEL[e.toStatus as SubmissionStatus] ?? e.toStatus}</strong> <span className="text-muted">by {e.actorLabel.replace(/ <.*>/, "")}</span></p>
                    <p className="text-xs text-muted">{formatDate(e.createdAt, true)}{e.note ? ` · ${e.note}` : ""}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="card p-5 text-sm">
            <p className="kicker mb-3">Limits that applied</p>
            <p className="mb-2 text-muted">{ctx.tierName}{ctx.organizationName ? ` · ${ctx.organizationName}` : ""}</p>
            <p className="text-muted">{ctx.limits.maxFileMb} MB/file · {ctx.limits.maxFilesPerSubmission} files · {ctx.limits.maxTotalMbPerSubmission} MB total · {ctx.limits.submissionsPerMonth}/month · video {ctx.limits.allowVideos ? "yes" : "no"}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
