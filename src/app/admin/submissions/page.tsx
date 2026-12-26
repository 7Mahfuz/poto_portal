import { and, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { submissions } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { adminRows } from "@/lib/admin-queries";
import { STATUS_LABEL, SUBMISSION_STATUSES } from "@/lib/constants";
import { AdminSubmissionTable } from "@/components/AdminSubmissionTable";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "All submissions" };

export default async function AllSubmissions({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; type?: string }> }) {
  const sp = await searchParams;
  await requireStaff();
  const db = await getDb();
  const q = sp.q?.trim();
  const rows = await adminRows(
    db,
    and(
      sp.status ? eq(submissions.status, sp.status) : undefined,
      sp.type ? eq(submissions.submitterType, sp.type) : undefined,
      q ? or(ilike(submissions.title, `%${q}%`), ilike(submissions.code, `%${q}%`), ilike(submissions.contactEmail, `%${q}%`), ilike(submissions.contactName, `%${q}%`)) : undefined,
    ),
    "recent",
  );
  return (
    <div>
      <PageHeader kicker="Editorial" title="All submissions" />
      <form className="mb-5 grid gap-2 sm:grid-cols-[1fr_200px_160px_auto]">
        <input name="q" defaultValue={q} className="input" placeholder="Search title, code, contact name or email" />
        <select name="status" defaultValue={sp.status ?? ""} className="input">
          <option value="">Any status</option>
          {SUBMISSION_STATUSES.filter((s) => s !== "draft").map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select name="type" defaultValue={sp.type ?? ""} className="input">
          <option value="">Any source</option>
          <option value="partner">Partner</option>
          <option value="community">Community</option>
          <option value="guest">Guest</option>
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      {rows.length ? <AdminSubmissionTable rows={rows} /> : <Empty title="No submissions found" />}
    </div>
  );
}
