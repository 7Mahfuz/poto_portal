import Link from "next/link";
import { inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { submissions } from "@/db/schema";
import { requireStaff, isAdmin } from "@/lib/auth";
import { AdminNav } from "@/components/AdminNav";
import { Logo } from "@/components/ui";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { getTheme } from "@/lib/theme-server";
import { logoutAction } from "@/app/(site)/auth-actions";

export const metadata = { title: { default: "Editorial admin", template: "%s · Potomac24 Admin" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(submissions).where(inArray(submissions.status, ["submitted"]));
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="bg-panel text-white">
       <div className="px-4 py-5 lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto">
        <Link href="/admin" className="mb-1 block px-3">
          <Logo dark className="h-6 w-auto" />
        </Link>
        <p className="mb-6 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Editorial admin</p>
        <AdminNav isAdmin={isAdmin(user)} queueCount={n} />
        <ThemeSwitcher initial={await getTheme()} onPanel className="ml-3 mt-6 inline-flex" />
        <div className="mt-6 border-t border-white/10 px-3 pt-4 text-xs text-white/55">
          <p className="font-semibold text-white/85">{user.name}</p>
          <p className="truncate">{user.email} · {user.role}</p>
          <form action={logoutAction} className="mt-2">
            <button className="text-white/60 underline-offset-2 hover:text-white hover:underline">Sign out</button>
          </form>
        </div>
       </div>
      </aside>
      <main className="min-w-0 px-5 py-8 lg:px-10">{children}</main>
    </div>
  );
}
