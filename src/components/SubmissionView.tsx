import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { ExternalLink, File as FileIcon, Link as LinkIcon, Video } from "lucide-react";
import type { DB } from "@/db";
import { comments, statusEvents, submissionFiles, submissionLinks, organizations, type Submission } from "@/db/schema";
import { fileUrl, thumbUrl } from "@/lib/storage";
import { formatBytes, formatDate } from "@/lib/format";
import { STATUS_LABEL, type SubmissionStatus } from "@/lib/constants";
import { PROVIDER_LABEL, type CloudProvider } from "@/lib/cloudlinks";
import { SUBMITTER_EDITABLE, SUBMITTABLE, WITHDRAWABLE } from "@/lib/workflow";
import { StatusBadge, TypeBadge } from "./ui";
import { MessageBox, WithdrawButton, SubmitDraftButton } from "./SubmitterActions";

const STATUS_HELP: Partial<Record<SubmissionStatus, string>> = {
  draft: "Not sent yet. Submit it when you are ready.",
  submitted: "Waiting for an editor. You will get an email when the status changes.",
  in_review: "An editor is reviewing your submission.",
  changes_requested: "The editors asked for changes. Read their message, edit your submission and resubmit.",
  approved: "Approved for publication. It will appear on potomac24.com soon.",
  published: "Published. Thank you!",
  rejected: "This submission was not accepted for publication.",
  withdrawn: "You withdrew this submission.",
};

/** What the submitter (partner, community or guest) sees: no internal notes. */
export async function SubmissionView({
  db,
  submission: s,
  canEdit,
  guestToken,
  editHref,
}: {
  db: DB;
  submission: Submission;
  canEdit: boolean;
  guestToken?: string;
  editHref: string;
}) {
  const [files, links, events, msgs, org] = await Promise.all([
    db.query.submissionFiles.findMany({ where: eq(submissionFiles.submissionId, s.id) }),
    db.query.submissionLinks.findMany({ where: eq(submissionLinks.submissionId, s.id) }),
    db.query.statusEvents.findMany({ where: eq(statusEvents.submissionId, s.id), orderBy: asc(statusEvents.createdAt) }),
    db.query.comments.findMany({ where: eq(comments.submissionId, s.id), orderBy: asc(comments.createdAt) }),
    s.organizationId ? db.query.organizations.findFirst({ where: eq(organizations.id, s.organizationId) }) : null,
  ]);
  const visibleMsgs = msgs.filter((m) => m.visibility === "submitter");
  const uploaded = files.filter((f) => f.status === "uploaded");
  const media = await Promise.all(uploaded.map(async (f) => ({ f, url: await fileUrl(f), thumb: f.kind === "image" ? await thumbUrl(f) : null })));
  const status = s.status as SubmissionStatus;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <div className={`card p-5 ${status === "changes_requested" ? "border-amber-300 bg-amber-50/60" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={s.status} />
              <TypeBadge type={s.submitterType} priority={s.priority} />
              {org && <span className="text-sm text-muted">on behalf of <strong className="text-ink">{org.name}</strong></span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {canEdit && SUBMITTER_EDITABLE.includes(status) && <Link className="btn-secondary btn-sm" href={editHref}>Edit</Link>}
              {canEdit && SUBMITTABLE.includes(status) && <SubmitDraftButton submissionId={s.id} guestToken={guestToken} label={status === "changes_requested" ? "Resubmit" : "Submit for review"} />}
              {WITHDRAWABLE.includes(status) && <WithdrawButton submissionId={s.id} guestToken={guestToken} />}
            </div>
          </div>
          <p className="mt-3 text-sm text-muted">{STATUS_HELP[status]}</p>
        </div>

        <article className="card p-7">
          {s.category && <p className="kicker mb-3 text-brand-red">{s.category}</p>}
          <h2 className="font-serif text-2xl font-bold leading-tight">{s.title || "Untitled"}</h2>
          {s.subtitle && <p className="mt-2 font-serif text-lg text-muted">{s.subtitle}</p>}
          {s.summary && <p className="mt-4 border-l-2 border-navy pl-4 text-[15px] leading-relaxed text-ink/80">{s.summary}</p>}
          {s.embargoAt && <p className="mt-4 text-sm font-semibold text-amber-800">Embargoed until {formatDate(s.embargoAt, true)} ET</p>}
          <div className="prose-body mt-6 font-serif text-[16px] text-ink">
            {s.body.split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}
          </div>
        </article>

        {(media.length > 0 || links.length > 0) && (
          <section className="card p-6">
            <h3 className="mb-4 font-semibold">Media</h3>
            {media.some((m) => m.thumb) && (
              <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {media.filter((m) => m.thumb).map(({ f, url, thumb }) => (
                  <a key={f.id} href={url} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-lg border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumb!} alt={f.filename} className="aspect-[3/2] w-full object-cover transition group-hover:scale-[1.02]" />
                  </a>
                ))}
              </div>
            )}
            <ul className="divide-y divide-line text-sm">
              {media.filter((m) => !m.thumb).map(({ f, url }) => (
                <li key={f.id} className="flex items-center gap-3 py-2.5">
                  {f.kind === "video" ? <Video className="size-4 text-muted" aria-hidden /> : <FileIcon className="size-4 text-muted" aria-hidden />}
                  <a className="truncate font-medium text-navy hover:underline" href={url} target="_blank" rel="noreferrer">{f.filename}</a>
                  <span className="ml-auto shrink-0 text-xs text-muted">{formatBytes(f.sizeBytes)}</span>
                </li>
              ))}
              {links.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2.5">
                  <LinkIcon className="size-4 text-muted" aria-hidden />
                  <a className="truncate font-medium text-navy hover:underline" href={l.url} target="_blank" rel="noreferrer noopener">
                    {l.label || l.url}
                  </a>
                  <span className="ml-auto shrink-0 text-xs text-muted">{PROVIDER_LABEL[l.provider as CloudProvider]}</span>
                  {l.checkStatus === "requires_sign_in" && <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">Not public</span>}
                  <ExternalLink className="size-3.5 shrink-0 text-muted" aria-hidden />
                </li>
              ))}
            </ul>
            {links.some((l) => l.checkStatus === "requires_sign_in") && (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
                One of your links asks for sign-in. Set sharing to &quot;Anyone with the link can view&quot; so our editors can open it.
              </p>
            )}
          </section>
        )}
      </div>

      <aside className="space-y-6">
        <section className="card p-5">
          <h3 className="mb-4 font-semibold">Messages</h3>
          {visibleMsgs.length === 0 && <p className="text-sm text-muted">No messages yet.</p>}
          <ul className="space-y-3">
            {visibleMsgs.map((m) => (
              <li key={m.id} className={`rounded-lg p-3 text-sm ${m.fromStaff ? "bg-navy-50" : "bg-paper"}`}>
                <p className="mb-1 text-xs font-semibold text-muted">
                  {m.fromStaff ? `${m.authorLabel} · Potomac24 Editorial` : m.authorLabel} · {formatDate(m.createdAt, true)}
                </p>
                <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
              </li>
            ))}
          </ul>
          {!["withdrawn"].includes(status) && <MessageBox submissionId={s.id} guestToken={guestToken} />}
        </section>

        <section className="card p-5">
          <h3 className="mb-4 font-semibold">Timeline</h3>
          <ol className="relative space-y-4 border-l border-line pl-5">
            <li>
              <span className="absolute -left-1.5 mt-1 size-3 rounded-full border-2 border-surface bg-slate-300" aria-hidden />
              <p className="text-sm font-medium">Created</p>
              <p className="text-xs text-muted">{formatDate(s.createdAt, true)}</p>
            </li>
            {events.map((e) => (
              <li key={e.id}>
                <span className="absolute -left-1.5 mt-1 size-3 rounded-full border-2 border-surface bg-accent" aria-hidden />
                <p className="text-sm font-medium">{STATUS_LABEL[e.toStatus as SubmissionStatus] ?? e.toStatus}</p>
                <p className="text-xs text-muted">{formatDate(e.createdAt, true)}{e.note ? ` · ${e.note}` : ""}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="card p-5 text-sm">
          <h3 className="mb-3 font-semibold">Details</h3>
          <dl className="space-y-1.5">
            <div className="flex justify-between gap-2"><dt className="text-muted">Tracking code</dt><dd className="font-mono">{s.code}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Contact</dt><dd className="truncate">{s.contactName}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Files</dt><dd>{uploaded.length} · {formatBytes(uploaded.reduce((a, f) => a + f.sizeBytes, 0))}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Submitted</dt><dd>{formatDate(s.submittedAt)}</dd></div>
          </dl>
        </section>
      </aside>
    </div>
  );
}
