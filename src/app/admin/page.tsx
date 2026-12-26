import Link from "next/link";
import { gte, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { submissions, organizations, users } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { adminRows } from "@/lib/admin-queries";
import { AdminSubmissionTable } from "@/components/AdminSubmissionTable";
import { Flash, PageHeader, Stat } from "@/components/ui";

export const metadata = { title: "Overview" };

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ flash?: string }> }) {
  const { flash } = await searchParams;
  const user = await requireStaff();
  const db = await getDb();
  const counts = await db.select({ status: submissions.status, n: sql<number>`count(*)::int` }).from(submissions).groupBy(submissions.status);
  const c = (s: string) => counts.find((x) => x.status === s)?.n ?? 0;
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const [{ month }] = await db.select({ month: sql<number>`count(*)::int` }).from(submissions).where(gte(submissions.submittedAt, monthStart));
  const byType = await db.select({ t: submissions.submitterType, n: sql<number>`count(*)::int` }).from(submissions).where(sql`${submissions.status} <> 'draft'`).groupBy(submissions.submitterType);
  const [{ orgs }] = await db.select({ orgs: sql<number>`count(*)::int` }).from(organizations);
  const [{ people }] = await db.select({ people: sql<number>`count(*)::int` }).from(users);
  const urgent = await adminRows(db, inArray(submissions.status, ["submitted"]), "queue", 6);
  const total = byType.reduce((a, b) => a + b.n, 0) || 1;

  return (
    <div>
      <Flash message={flash} />
      <PageHeader kicker="Editorial admin" title={`Good to see you, ${user.name.split(" ")[0]}`} description="Every submission, partner or guest, passes editorial screening, review and approval before publication." />
      <div className="mb-8 grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Stat label="New, unreviewed" value={c("submitted")} href="/admin/queue?status=submitted" accent={c("submitted") > 0} />
        <Stat label="In review" value={c("in_review")} href="/admin/queue?status=in_review" />
        <Stat label="Waiting on submitter" value={c("changes_requested")} href="/admin/queue?status=changes_requested" />
        <Stat label="Approved, not yet published" value={c("approved")} href="/admin/queue?status=approved" />
        <Stat label="Submitted this month" value={month} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Next up <span className="font-normal text-muted">(partners first, then oldest)</span></h2>
            <Link href="/admin/queue" className="text-sm font-semibold text-navy hover:underline">Open queue →</Link>
          </div>
          {urgent.length ? <AdminSubmissionTable rows={urgent} showWaiting /> : <div className="card p-8 text-center text-sm text-muted">Inbox zero. Nothing waiting for review.</div>}
        </div>
        <div className="space-y-4">
          <div className="card p-5">
            <p className="kicker mb-4">Submissions by source</p>
            {["partner", "community", "guest"].map((t) => {
              const n = byType.find((b) => b.t === t)?.n ?? 0;
              return (
                <div key={t} className="mb-3">
                  <div className="mb-1 flex justify-between text-sm"><span className="capitalize">{t}</span><span className="tabular-nums text-muted">{n}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-paper"><div className={`h-full ${t === "partner" ? "bg-accent" : t === "community" ? "bg-accent/50" : "bg-slate-300"}`} style={{ width: `${(n / total) * 100}%` }} /></div>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Partner orgs" value={orgs} href="/admin/organizations" />
            <Stat label="Users" value={people} href="/admin/users" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Published" value={c("published")} href="/admin/submissions?status=published" />
            <Stat label="Not accepted" value={c("rejected")} href="/admin/submissions?status=rejected" />
          </div>
        </div>
      </div>
    </div>
  );
}
