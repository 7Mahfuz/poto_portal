import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users, tiers, submissions } from "@/db/schema";
import { requireAdmin, getMyOrganizations } from "@/lib/auth";
import { FALLBACK_LIMITS, resolveContext } from "@/lib/limits";
import { adminRows } from "@/lib/admin-queries";
import { MEMBER_ROLES } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { Flash, PageHeader, Section } from "@/components/ui";
import { OverrideFields } from "@/components/LimitFields";
import { AdminSubmissionTable } from "@/components/AdminSubmissionTable";
import { updateUserAction } from "../../admin-actions";

export default async function AdminUserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ flash?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireAdmin();
  const db = await getDb();
  const u = await db.query.users.findFirst({ where: eq(users.id, id) });
  if (!u) notFound();
  const allTiers = await db.select().from(tiers).orderBy(asc(tiers.sortOrder));
  const orgs = await getMyOrganizations(u.id);
  const personal = await resolveContext(db, { ...u, limitOverrides: {} }, null);
  const orgCtxs = await Promise.all(orgs.map(async (o) => ({ o, ctx: await resolveContext(db, u, o.org.id) })));
  const subs = await adminRows(db, eq(submissions.submitterUserId, u.id), "recent", 20);

  return (
    <div>
      <Flash message={sp.flash} />
      <Flash message={sp.error} tone="error" />
      <PageHeader kicker={u.email} title={u.name} description={`${u.jobTitle ?? ""} · joined ${formatDate(u.createdAt)}`} actions={<Link href="/admin/users" className="btn-secondary">All users</Link>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <form action={updateUserAction} className="space-y-6">
          <input type="hidden" name="id" value={u.id} />
          <Section title="Account">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="label">Role</label>
                <select name="role" className="input" defaultValue={u.role}>
                  <option value="contributor">Contributor</option>
                  <option value="editor">Editor (reviews submissions)</option>
                  <option value="admin">Administrator (all settings)</option>
                </select>
              </div>
              <div>
                <label className="label">Personal access level</label>
                <select name="tierId" className="input" defaultValue={u.tierId}>
                  {allTiers.filter((t) => t.id !== "guest").map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <p className="hint">Used when submitting as themselves, not for an organization.</p>
              </div>
              <div>
                <label className="label">Status</label>
                <select name="status" className="input" defaultValue={u.status}>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended (signed out, cannot sign in)</option>
                </select>
              </div>
            </div>
          </Section>
          <Section title="Personal overrides" description="Apply on top of the user's level or organization, wherever they submit.">
            <OverrideFields base={allTiers.find((t) => t.id === u.tierId)?.limits ?? FALLBACK_LIMITS} overrides={u.limitOverrides} baseLabel="Level / org" />
          </Section>
          <button className="btn-primary">Save user</button>
        </form>
        <div className="space-y-6">
          <Section title="Organizations">
            {orgs.length === 0 ? <p className="text-sm text-muted">Not a representative of any organization.</p> : (
              <ul className="space-y-3 text-sm">
                {orgCtxs.map(({ o, ctx }) => (
                  <li key={o.org.id}>
                    <Link href={`/admin/organizations/${o.org.id}`} className="font-semibold text-navy hover:underline">{o.org.name}</Link>
                    <p className="text-xs text-muted">{MEMBER_ROLES[o.role]} · effective: {ctx.limits.maxFileMb} MB/file, {ctx.limits.submissionsPerMonth}/month{ctx.limits.priorityReview ? ", priority" : ""}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Effective limits (personal)">
            <p className="text-sm text-muted">{personal.tierName}: {personal.limits.maxFileMb} MB/file · {personal.limits.maxFilesPerSubmission} files · {personal.limits.submissionsPerMonth}/month · video {personal.limits.allowVideos ? "yes" : "no"}</p>
          </Section>
        </div>
      </div>
      <div className="mt-8">
        <h2 className="mb-3 font-semibold">Submissions</h2>
        {subs.length ? <AdminSubmissionTable rows={subs} /> : <p className="text-sm text-muted">None.</p>}
      </div>
    </div>
  );
}
