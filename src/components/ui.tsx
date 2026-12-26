import Link from "next/link";
import { STATUS_LABEL, STATUS_TIP, TYPE_TIP, SUBMITTER_TYPE_LABEL, type SubmissionStatus } from "@/lib/constants";
import { BadgeCheck, CircleQuestionMark, Star } from "lucide-react";

const STATUS_STYLE: Record<SubmissionStatus, string> = {
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  submitted: "bg-sky-50 text-sky-800 ring-sky-200",
  in_review: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  changes_requested: "bg-amber-50 text-amber-800 ring-amber-200",
  approved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  published: "bg-emerald-600 text-white ring-emerald-600",
  rejected: "bg-rose-50 text-rose-800 ring-rose-200",
  withdrawn: "bg-slate-50 text-slate-500 ring-slate-200",
};

export function StatusBadge({ status }: { status: string }) {
  const s = status as SubmissionStatus;
  return (
    <span data-tip={STATUS_TIP[s]} className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLE[s] ?? STATUS_STYLE.draft}`}>
      {STATUS_LABEL[s] ?? status}
    </span>
  );
}

export function TypeBadge({ type, priority }: { type: string; priority?: number }) {
  const style =
    type === "partner"
      ? "bg-accent text-white ring-accent"
      : type === "community"
        ? "bg-navy-50 text-navy ring-navy-100"
        : "bg-surface text-muted ring-line";
  return (
    <span className="inline-flex items-center gap-1">
      <span data-tip={TYPE_TIP[type]} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset ${style}`}>
        {type === "partner" && <BadgeCheck className="size-3" aria-hidden />}
        {SUBMITTER_TYPE_LABEL[type] ?? type}
      </span>
      {!!priority && priority > 0 && (
        <span data-tip="Moves ahead of standard submissions in the review queue" className="inline-flex items-center gap-1 rounded-full bg-brand-red/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-red">
          <Star className="size-3 fill-current" aria-hidden />
          Priority
        </span>
      )}
    </span>
  );
}

/** A small "?" that explains the thing next to it, on hover or keyboard focus. */
export function InfoTip({ text }: { text: string }) {
  return (
    <span data-tip={text} tabIndex={0} role="img" aria-label="More information" className="inline-flex cursor-help rounded-full align-[-2px] text-muted hover:text-navy">
      <CircleQuestionMark className="size-3.5" aria-hidden />
    </span>
  );
}

export function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {kicker && <p className="kicker mb-2">{kicker}</p>}
        <h1 className="font-serif text-3xl font-bold tracking-tight text-ink">{title}</h1>
        {description && <div className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{description}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Flash({ message, tone = "success" }: { message?: string | null; tone?: "success" | "error" }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
        tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      {message}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <p className="font-serif text-lg font-bold">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, href, accent }: { label: string; value: number | string; href?: string; accent?: boolean }) {
  const inner = (
    <div className={`card p-5 transition ${href ? "hover:border-navy/30 hover:shadow-sm" : ""}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-2 font-serif text-3xl font-bold tabular-nums ${accent ? "text-brand-red" : "text-ink"}`}>{value}</p>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export function Section({ title, description, children, actions }: { title: string; description?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="card">
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Logo({ dark = false, className = "h-8 w-auto" }: { dark?: boolean; className?: string }) {
  // Both files are in the page and CSS shows one, so switching theme needs no reload.
  /* eslint-disable @next/next/no-img-element */
  return (
    <>
      {!dark && <img src="/logo.png" alt="Potomac24" className={`${className} dark:hidden`} />}
      <img src="/logo-dark.png" alt="Potomac24" className={`${className} ${dark ? "" : "hidden dark:block"}`} />
    </>
  );
}
