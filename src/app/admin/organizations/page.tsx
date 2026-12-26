import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { BadgeCheck, Plus } from "lucide-react";
import { getDb } from "@/db";
import { organizations, tiers, memberships, submissions } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { ORG_TYPES } from "@/lib/constants";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { createOrgAction } from "../admin-actions";

export const metadata = { title: "Partner organizations" };

export default async function OrgsPage({ searchParams }: { searchParams: Promise<{ flash?: string; error?: string; new?: string }> }) {
  const sp = await searchParams;
  await requireAdmin();
  const db = await getDb();
  const rows = await db
    .select({
      o: organizations,
      tierName: tiers.name,
      members: sql<number>`(select count(*)::int from ${memberships} m where m.organization_id = ${organizations.id})`,
      subs: sql<number>`(select count(*)::int from ${submissions} s where s.organization_id = ${organizations.id} and s.status <> 'draft')`,
    })
    .from(organizations)
    .leftJoin(tiers, eq(tiers.id, organizations.tierId))
    .orderBy(asc(organizations.name));
  const allTiers = await db.select().from(tiers).orderBy(asc(tiers.sortOrder));

  return (
    <div>
      <Flash message={sp.flash} />
      <Flash message={sp.error} tone="error" />
      <PageHeader
        kicker="Ecosystem Partners"
        title="Partner organizations"
        description="Verified institutions get their own profile, several representatives, higher limits and priority review. Partners join only by invitation."
      />
      <details className="card mb-6 p-5" open={sp.new === "1" || rows.length === 0}>
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-navy"><Plus className="size-4" aria-hidden /> Add a partner organization</summary>
        <form action={createOrgAction} className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">Organization name</label>
            <input id="name" name="name" className="input" required placeholder="e.g. Maryland Technology Development Corporation" />
          </div>
          <div>
            <label className="label" htmlFor="type">Type</label>
            <select id="type" name="type" className="input" defaultValue="state_agency">
              {Object.entries(ORG_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="website">Website</label>
            <input id="website" name="website" className="input" placeholder="https://" />
          </div>
          <div>
            <label className="label" htmlFor="emailDomain">Required email domain <span className="font-normal text-muted">(optional)</span></label>
            <input id="emailDomain" name="emailDomain" className="input" placeholder="tedco.md" />
            <p className="hint">Only addresses at this domain can be invited by the organization.</p>
          </div>
          <div>
            <label className="label" htmlFor="tierId">Access level</label>
            <select id="tierId" name="tierId" className="input" defaultValue="partner">
              {allTiers.filter((t) => t.id !== "guest").map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ownerEmail">First representative (owner) email</label>
            <input id="ownerEmail" name="ownerEmail" type="email" className="input" placeholder="communications@organization.org" />
            <p className="hint">They get an invitation link to set up their account.</p>
          </div>
          <div className="md:col-span-2"><button className="btn-primary">Create and invite</button></div>
        </form>
      </details>
      {rows.length === 0 ? (
        <Empty title="No partner organizations yet" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead className="border-b border-line bg-paper/60">
              <tr><th className="th">Organization</th><th className="th">Access level</th><th className="th">Representatives</th><th className="th">Submissions</th><th className="th">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ o, tierName, members, subs }) => (
                <tr key={o.id} className="hover:bg-paper/60">
                  <td className="td">
                    <Link href={`/admin/organizations/${o.id}`} className="flex items-center gap-1.5 font-semibold hover:text-navy hover:underline">
                      {o.verified && <BadgeCheck className="size-4 text-navy" aria-hidden />} {o.name}
                    </Link>
                    <p className="text-xs text-muted">{ORG_TYPES[o.type]}{o.emailDomain ? ` · @${o.emailDomain}` : ""}</p>
                  </td>
                  <td className="td">
                    {tierName}
                    {Object.keys(o.limitOverrides ?? {}).length > 0 && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">{Object.keys(o.limitOverrides).length} custom</span>}
                  </td>
                  <td className="td tabular-nums">{members}</td>
                  <td className="td tabular-nums">{subs}</td>
                  <td className="td">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${o.status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{o.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
