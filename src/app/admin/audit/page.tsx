import { desc, ilike } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLog } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Audit log" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  await requireAdmin();
  const db = await getDb();
  const rows = await db.select().from(auditLog).where(q ? ilike(auditLog.action, `%${q}%`) : undefined).orderBy(desc(auditLog.createdAt)).limit(300);
  return (
    <div>
      <PageHeader kicker="Security" title="Audit log" description="Every sign-in, submission, decision, permission change and invitation. Latest 300." />
      <form className="mb-5 flex max-w-md gap-2">
        <input name="q" defaultValue={q} className="input" placeholder="Filter by action, e.g. org. or submission.approved" />
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead className="border-b border-line bg-paper/60"><tr><th className="th">When</th><th className="th">Who</th><th className="th">Action</th><th className="th">Details</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="td whitespace-nowrap text-xs text-muted">{formatDate(r.createdAt, true)}</td>
                <td className="td text-xs">{r.actorLabel}</td>
                <td className="td"><code className="rounded bg-paper px-1.5 py-0.5 text-xs">{r.action}</code></td>
                <td className="td max-w-md truncate font-mono text-[11px] text-muted" data-tip={JSON.stringify(r.details)}>
                  {Object.entries(r.details ?? {}).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join("  ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
