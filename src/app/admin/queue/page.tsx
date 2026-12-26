import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { submissions } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { adminRows } from "@/lib/admin-queries";
import { ACTIVE_QUEUE } from "@/lib/workflow";
import { STATUS_LABEL } from "@/lib/constants";
import { AdminSubmissionTable } from "@/components/AdminSubmissionTable";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "Review queue" };

export default async function Queue({ searchParams }: { searchParams: Promise<{ status?: string; type?: string; mine?: string }> }) {
  const sp = await searchParams;
  const user = await requireStaff();
  const db = await getDb();
  const statuses = sp.status && ACTIVE_QUEUE.includes(sp.status as never) ? [sp.status] : ACTIVE_QUEUE;
  const rows = await adminRows(
    db,
    and(
      inArray(submissions.status, statuses),
      sp.type ? eq(submissions.submitterType, sp.type) : undefined,
      sp.mine ? eq(submissions.assignedEditorId, user.id) : undefined,
    ),
    "queue",
  );
  const chip = (label: string, params: Record<string, string | undefined>, active: boolean) => {
    const q = new URLSearchParams(Object.entries({ ...sp, ...params }).filter(([, v]) => v) as [string, string][]);
    return (
      <Link key={label} href={`/admin/queue${q.size ? `?${q}` : ""}`} className={`rounded-full px-3 py-1 text-sm ${active ? "bg-accent text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink"}`}>
        {label}
      </Link>
    );
  };
  return (
    <div>
      <PageHeader kicker="Editorial" title="Review queue" description="Priority partners first, then oldest first. Drafts are never shown." />
      <div className="mb-3 flex flex-wrap gap-2">
        {chip("All active", { status: undefined }, !sp.status)}
        {ACTIVE_QUEUE.map((s) => chip(STATUS_LABEL[s], { status: s }, sp.status === s))}
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {chip("All sources", { type: undefined }, !sp.type)}
        {chip("Partners", { type: "partner" }, sp.type === "partner")}
        {chip("Community", { type: "community" }, sp.type === "community")}
        {chip("Guests", { type: "guest" }, sp.type === "guest")}
        {chip("Assigned to me", { mine: sp.mine ? undefined : "1" }, !!sp.mine)}
      </div>
      {rows.length ? <AdminSubmissionTable rows={rows} showWaiting /> : <Empty title="Nothing here">No submissions match these filters.</Empty>}
    </div>
  );
}
