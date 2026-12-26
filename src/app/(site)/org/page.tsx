import Link from "next/link";
import { eq } from "drizzle-orm";
import { BadgeCheck, Globe, Mail } from "lucide-react";
import { getDb } from "@/db";
import { tiers } from "@/db/schema";
import { requireUser, getMyOrganizations } from "@/lib/auth";
import { canManageOrg, orgLimits } from "@/lib/orgs";
import { LIMIT_FIELDS } from "@/lib/limits";
import { ORG_TYPES, MEMBER_ROLES } from "@/lib/constants";
import { Empty, Flash, PageHeader, Section } from "@/components/ui";
import { MembersPanel } from "@/components/OrgPanels";
import { updateOrgProfile, inviteAction, revokeInviteAction, memberRoleAction } from "./actions";

export const metadata = { title: "Organization" };

export default async function OrgPage({ searchParams }: { searchParams: Promise<{ id?: string; flash?: string; error?: string; invite?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/org");
  const mine = await getMyOrganizations(user.id);
  if (!mine.length)
    return <Empty title="You are not part of a partner organization">Ecosystem Partner access is by invitation. Contact editor@potomac24.com.</Empty>;
  const current = mine.find((m) => m.org.id === sp.id) ?? mine[0];
  const { org, role } = current;
  const db = await getDb();
  const canManage = canManageOrg(role, user);
  const limits = await orgLimits(db, org.id);
  const tier = await db.query.tiers.findFirst({ where: eq(tiers.id, org.tierId) });

  return (
    <div>
      <Flash message={sp.flash} />
      <Flash message={sp.error} tone="error" />
      <PageHeader
        kicker={`${ORG_TYPES[org.type] ?? "Organization"} · your role: ${MEMBER_ROLES[role]}`}
        title={org.name}
        description={
          <span className="inline-flex items-center gap-1.5">
            {org.verified && <><BadgeCheck className="size-4 text-navy" aria-hidden /> Verified Ecosystem Partner ·</>} {tier?.name}
          </span>
        }
        actions={
          <>
            {mine.length > 1 && mine.map((m) => m.org.id !== org.id && <Link key={m.org.id} href={`/org?id=${m.org.id}`} className="btn-secondary">{m.org.name}</Link>)}
            <Link href="/dashboard" className="btn-secondary">Submissions</Link>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Section title="Organization profile" description={canManage ? "Shown to editors with every submission." : "Only owners and admins can edit."}>
            {canManage ? (
              <form action={updateOrgProfile} className="space-y-4">
                <input type="hidden" name="orgId" value={org.id} />
                <div>
                  <label className="label" htmlFor="description">About</label>
                  <textarea id="description" name="description" className="input min-h-24" defaultValue={org.description} maxLength={1500} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="website">Website</label>
                    <input id="website" name="website" className="input" defaultValue={org.website ?? ""} placeholder="https://" />
                  </div>
                  <div>
                    <label className="label" htmlFor="contactEmail">Press contact email</label>
                    <input id="contactEmail" name="contactEmail" className="input" defaultValue={org.contactEmail ?? ""} />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="logoUrl">Logo URL</label>
                  <input id="logoUrl" name="logoUrl" className="input" defaultValue={org.logoUrl ?? ""} placeholder="https://" />
                </div>
                <button className="btn-primary">Save profile</button>
              </form>
            ) : (
              <div className="space-y-2 text-sm">
                <p className="leading-relaxed">{org.description || "No description yet."}</p>
                {org.website && <p className="flex items-center gap-2 text-muted"><Globe className="size-4" aria-hidden /> {org.website}</p>}
                {org.contactEmail && <p className="flex items-center gap-2 text-muted"><Mail className="size-4" aria-hidden /> {org.contactEmail}</p>}
              </div>
            )}
          </Section>
          <MembersPanel
            db={db}
            org={org}
            actor={user}
            canManage={canManage}
            maxReps={limits.maxRepresentatives}
            newInviteToken={sp.invite}
            actions={{ invite: inviteAction, revoke: revokeInviteAction, role: memberRoleAction }}
          />
        </div>
        <aside>
          <Section title="Partner privileges" description="Set by Potomac24. Contact us to change them.">
            <dl className="space-y-2 text-sm">
              {LIMIT_FIELDS.map((f) => (
                <div key={f.key} className="flex justify-between gap-3">
                  <dt className="text-muted">{f.label}</dt>
                  <dd className="shrink-0 font-medium tabular-nums">
                    {f.kind === "boolean" ? (limits[f.key] ? "Yes" : "No") : `${limits[f.key]}${f.unit ? ` ${f.unit}` : ""}`}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        </aside>
      </div>
    </div>
  );
}
