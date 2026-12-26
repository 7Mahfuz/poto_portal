import Link from "next/link";
import { desc, eq, inArray, or } from "drizzle-orm";
import { Plus } from "lucide-react";
import { getDb } from "@/db";
import { submissions, organizations } from "@/db/schema";
import { requireUser, getMyOrganizations, isStaff } from "@/lib/auth";
import { resolveContext } from "@/lib/limits";
import { formatDate, timeAgo } from "@/lib/format";
import { Empty, Flash, PageHeader, StatusBadge, Stat, TypeBadge } from "@/components/ui";
import { STATUS_LABEL, type SubmissionStatus } from "@/lib/constants";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ flash?: string; status?: string; org?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/dashboard");
  const db = await getDb();
  const orgs = await getMyOrganizations(user.id);
  const orgIds = orgs.map((o) => o.org.id);
  const rows = await db
    .select({ s: submissions, orgName: organizations.name })
    .from(submissions)
    .leftJoin(organizations, eq(organizations.id, submissions.organizationId))
    .where(orgIds.length ? or(eq(submissions.submitterUserId, user.id), inArray(submissions.organizationId, orgIds)) : eq(submissions.submitterUserId, user.id))
    .orderBy(desc(submissions.updatedAt));

  const filtered = rows.filter((r) => (!sp.status || r.s.status === sp.status) && (!sp.org || (sp.org === "me" ? !r.s.organizationId : r.s.organizationId === sp.org)));
  const count = (st: string[]) => rows.filter((r) => st.includes(r.s.status)).length;
  const personal = await resolveContext(db, user, null);
  const firstOrgCtx = orgs[0] ? await resolveContext(db, user, orgs[0].org.id) : null;

  return (
    <div>
      <Flash message={sp.flash} />
      <PageHeader
        kicker={orgs.length ? `Ecosystem Partner · ${orgs.map((o) => o.org.name).join(", ")}` : "Community Contributor"}
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description={orgs.length ? "Submissions from you and your organization's other representatives." : "Your submissions and their review status."}
        actions={
          <>
            {isStaff(user) && <Link href="/admin" className="btn-secondary">Editorial admin</Link>}
            <Link href="/submit" className="btn-primary"><Plus className="size-4" aria-hidden /> New submission</Link>
          </>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Drafts" value={count(["draft"])} href="/dashboard?status=draft" />
        <Stat label="With editors" value={count(["submitted", "in_review"])} href="/dashboard?status=submitted" />
        <Stat label="Needs your changes" value={count(["changes_requested"])} href="/dashboard?status=changes_requested" accent={count(["changes_requested"]) > 0} />
        <Stat label="Published" value={count(["published"])} href="/dashboard?status=published" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <Link href="/dashboard" className={`rounded-full px-3 py-1 ${!sp.status ? "bg-accent text-white" : "bg-surface text-muted ring-1 ring-line"}`}>All ({rows.length})</Link>
            {(["draft", "submitted", "in_review", "changes_requested", "approved", "published", "rejected"] as SubmissionStatus[]).map((st) => (
              <Link key={st} href={`/dashboard?status=${st}`} className={`rounded-full px-3 py-1 ${sp.status === st ? "bg-accent text-white" : "bg-surface text-muted ring-1 ring-line"}`}>
                {STATUS_LABEL[st]}
              </Link>
            ))}
          </div>
          {filtered.length === 0 ? (
            <Empty title="No submissions here yet" action={<Link href="/submit" className="btn-primary">Submit a press release</Link>}>
              Drafts and submitted releases appear here with their review status.
            </Empty>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full">
                <thead className="border-b border-line bg-paper/60">
                  <tr><th className="th">Submission</th><th className="th hidden md:table-cell">Updated</th><th className="th">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map(({ s, orgName }) => (
                    <tr key={s.id} className="hover:bg-paper/60">
                      <td className="td">
                        <Link href={`/submissions/${s.id}`} className="font-semibold text-ink hover:text-navy hover:underline">{s.title || "Untitled draft"}</Link>
                        <p className="mt-0.5 text-xs text-muted">
                          <span className="font-mono">{s.code}</span> · {orgName ?? "Personal"} · {s.contactName}
                        </p>
                      </td>
                      <td className="td hidden whitespace-nowrap text-muted md:table-cell" data-tip={formatDate(s.updatedAt, true)}>{timeAgo(s.updatedAt)}</td>
                      <td className="td"><StatusBadge status={s.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <aside className="space-y-4">
          <div className="card p-5 text-sm">
            <p className="kicker mb-2">Your access</p>
            <div className="space-y-3">
              {firstOrgCtx && (
                <div>
                  <TypeBadge type="partner" priority={firstOrgCtx.priority} />
                  <p className="mt-2 text-muted">Up to {firstOrgCtx.limits.maxFileMb} MB per file, {firstOrgCtx.limits.submissionsPerMonth} releases a month{firstOrgCtx.limits.allowVideos ? ", video uploads" : ""}.</p>
                  <Link href="/org" className="mt-2 inline-block font-semibold text-navy hover:underline">Manage organization →</Link>
                </div>
              )}
              {!firstOrgCtx && (
                <div>
                  <TypeBadge type="community" />
                  <p className="mt-2 text-muted">Up to {personal.limits.maxFileMb} MB per file and {personal.limits.submissionsPerMonth} releases a month. Share larger media with Drive, OneDrive or Dropbox links.</p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
