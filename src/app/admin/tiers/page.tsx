import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { tiers, organizations, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { Flash, PageHeader } from "@/components/ui";
import { TierLimitFields } from "@/components/LimitFields";
import { updateTierAction, createTierAction } from "../admin-actions";

export const metadata = { title: "Access levels & limits" };

export default async function TiersPage({ searchParams }: { searchParams: Promise<{ flash?: string; error?: string }> }) {
  const sp = await searchParams;
  await requireAdmin();
  const db = await getDb();
  const all = await db.select().from(tiers).orderBy(asc(tiers.sortOrder));
  const orgCounts = await db.select({ t: organizations.tierId, n: sql<number>`count(*)::int` }).from(organizations).groupBy(organizations.tierId);
  const userCounts = await db.select({ t: users.tierId, n: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "contributor")).groupBy(users.tierId);
  return (
    <div>
      <Flash message={sp.flash} />
      <Flash message={sp.error} tone="error" />
      <PageHeader
        kicker="Configuration"
        title="Access levels & limits"
        description={
          <>Defaults for each kind of contributor. Organizations and individual users can override any value. Effective limit = <strong>level → organization override → user override</strong>.</>
        }
      />
      <div className="space-y-6">
        {all.map((t) => (
          <form key={t.id} id={t.id} action={updateTierAction} className="card scroll-mt-6 p-6">
            <input type="hidden" name="id" value={t.id} />
            <div className="mb-5 grid gap-4 md:grid-cols-[260px_1fr]">
              <div>
                <label className="label">Name</label>
                <input name="name" className="input font-semibold" defaultValue={t.name} />
                <p className="hint">
                  ID <code>{t.id}</code> · {t.id === "guest" ? "everyone without an account" : `${orgCounts.find((c) => c.t === t.id)?.n ?? 0} orgs, ${userCounts.find((c) => c.t === t.id)?.n ?? 0} users`} · updated {formatDate(t.updatedAt)}
                </p>
              </div>
              <div>
                <label className="label">Description</label>
                <textarea name="description" className="input min-h-[42px]" defaultValue={t.description} />
              </div>
            </div>
            <TierLimitFields limits={t.limits} />
            <button className="btn-primary mt-5">Save {t.name}</button>
          </form>
        ))}
        <form action={createTierAction} className="card grid gap-3 border-dashed p-6 md:grid-cols-[1fr_200px_200px_auto] md:items-end">
          <div><label className="label">New access level</label><input name="name" className="input" placeholder="e.g. Media Partner" required /></div>
          <div><label className="label">ID</label><input name="id" className="input" placeholder="media-partner" /></div>
          <div>
            <label className="label">Copy limits from</label>
            <select name="copyFrom" className="input">{all.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          </div>
          <button className="btn-secondary">Create</button>
        </form>
      </div>
    </div>
  );
}
