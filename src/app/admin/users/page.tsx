import Link from "next/link";
import { desc, ilike, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users, memberships, organizations, submissions } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { timeAgo } from "@/lib/format";
import { Flash, PageHeader } from "@/components/ui";

export const metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; flash?: string }> }) {
  const sp = await searchParams;
  await requireAdmin();
  const db = await getDb();
  const q = sp.q?.trim();
  const rows = await db
    .select({
      u: users,
      orgs: sql<string | null>`(select string_agg(o.name, ', ') from ${memberships} m join ${organizations} o on o.id = m.organization_id where m.user_id = ${users.id})`,
      subs: sql<number>`(select count(*)::int from ${submissions} s where s.submitter_user_id = ${users.id} and s.status <> 'draft')`,
    })
    .from(users)
    .where(q ? or(ilike(users.name, `%${q}%`), ilike(users.email, `%${q}%`)) : undefined)
    .orderBy(desc(users.createdAt));
  return (
    <div>
      <Flash message={sp.flash} />
      <PageHeader kicker="People" title="Users" description="Editors, administrators, partner representatives and community contributors. Guests have no account." />
      <form className="mb-5 flex max-w-lg gap-2">
        <input name="q" defaultValue={q} className="input" placeholder="Search name or email" />
        <button className="btn-secondary">Search</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead className="border-b border-line bg-paper/60">
            <tr><th className="th">User</th><th className="th">Role</th><th className="th">Organizations</th><th className="th">Submissions</th><th className="th">Last sign-in</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ u, orgs, subs }) => (
              <tr key={u.id} className="hover:bg-paper/60">
                <td className="td">
                  <Link className="font-semibold hover:text-navy hover:underline" href={`/admin/users/${u.id}`}>{u.name}</Link>
                  <p className="text-xs text-muted">{u.email}</p>
                </td>
                <td className="td">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${u.role === "admin" ? "bg-accent text-white" : u.role === "editor" ? "bg-navy-50 text-navy" : "bg-paper text-muted ring-1 ring-line"}`}>{u.role}</span>
                  {u.status !== "active" && <span className="ml-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800">suspended</span>}
                  {Object.keys(u.limitOverrides ?? {}).length > 0 && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">custom limits</span>}
                </td>
                <td className="td text-xs text-muted">{orgs ?? "—"}</td>
                <td className="td tabular-nums">{subs}</td>
                <td className="td text-xs text-muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
