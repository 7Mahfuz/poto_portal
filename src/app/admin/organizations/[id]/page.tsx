import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { organizations, tiers, submissions } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { mergeLimits, FALLBACK_LIMITS } from "@/lib/limits";
import { ORG_TYPES } from "@/lib/constants";
import { adminRows } from "@/lib/admin-queries";
import { Flash, PageHeader, Section } from "@/components/ui";
import { OverrideFields } from "@/components/LimitFields";
import { MembersPanel } from "@/components/OrgPanels";
import { AdminSubmissionTable } from "@/components/AdminSubmissionTable";
import { updateOrgAction, adminInviteAction, adminRevokeInviteAction, adminMemberRoleAction } from "../../admin-actions";

export default async function AdminOrgPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ flash?: string; error?: string; invite?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const admin = await requireAdmin();
  const db = await getDb();
  const org = await db.query.organizations.findFirst({ where: eq(organizations.id, id) });
  if (!org) notFound();
  const allTiers = await db.select().from(tiers).orderBy(asc(tiers.sortOrder));
  const tier = allTiers.find((t) => t.id === org.tierId);
  const effective = mergeLimits(tier?.limits ?? FALLBACK_LIMITS, org.limitOverrides);
  const subs = await adminRows(db, eq(submissions.organizationId, id), "recent", 20);

  return (
    <div>
      <Flash message={sp.flash} />
      <Flash message={sp.error} tone="error" />
      <PageHeader kicker={`${ORG_TYPES[org.type]} · ${tier?.name}`} title={org.name} actions={<Link href="/admin/organizations" className="btn-secondary">All organizations</Link>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <form action={updateOrgAction} className="space-y-6">
          <input type="hidden" name="id" value={org.id} />
          <Section title="Profile and verification">
            <div className="grid gap-4 md:grid-cols-2">
              <div><label className="label">Name</label><input name="name" className="input" defaultValue={org.name} required /></div>
              <div>
                <label className="label">Type</label>
                <select name="type" className="input" defaultValue={org.type}>{Object.entries(ORG_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </div>
              <div><label className="label">Website</label><input name="website" className="input" defaultValue={org.website ?? ""} /></div>
              <div><label className="label">Press contact email</label><input name="contactEmail" className="input" defaultValue={org.contactEmail ?? ""} /></div>
              <div className="md:col-span-2"><label className="label">About</label><textarea name="description" className="input min-h-20" defaultValue={org.description} /></div>
              <div>
                <label className="label">Required email domain</label>
                <input name="emailDomain" className="input" defaultValue={org.emailDomain ?? ""} placeholder="none" />
              </div>
              <div>
                <label className="label">Status</label>
                <select name="status" className="input" defaultValue={org.status}>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended (cannot submit)</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input type="checkbox" name="verified" defaultChecked={org.verified} className="size-4 accent-[var(--color-navy)]" /> Verified partner (shows the badge to editors and representatives)
              </label>
            </div>
          </Section>
          <Section title="Access level and individual privileges" description="Start from an access level, then override any limit just for this organization. Representatives can also get personal overrides on their user page.">
            <div className="mb-4 max-w-xs">
              <label className="label">Access level</label>
              <select name="tierId" className="input" defaultValue={org.tierId}>
                {allTiers.filter((t) => t.id !== "guest").map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <OverrideFields base={tier?.limits ?? FALLBACK_LIMITS} overrides={org.limitOverrides} baseLabel={tier?.name ?? "Level"} />
          </Section>
          <div className="flex gap-3">
            <button className="btn-primary">Save organization</button>
          </div>
        </form>
        <div className="space-y-6">
          <MembersPanel
            db={db}
            org={org}
            actor={admin}
            canManage
            maxReps={effective.maxRepresentatives}
            newInviteToken={sp.invite}
            actions={{ invite: adminInviteAction, revoke: adminRevokeInviteAction, role: adminMemberRoleAction }}
          />
        </div>
      </div>
      <div className="mt-8">
        <h2 className="mb-3 font-semibold">Recent submissions</h2>
        {subs.length ? <AdminSubmissionTable rows={subs} /> : <p className="text-sm text-muted">None yet.</p>}
      </div>
    </div>
  );
}
