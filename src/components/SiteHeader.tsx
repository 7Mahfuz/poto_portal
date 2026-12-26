import Link from "next/link";
import { getCurrentUser, getMyOrganizations, isStaff } from "@/lib/auth";
import { getTheme } from "@/lib/theme-server";
import { Logo } from "./ui";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { logoutAction } from "@/app/(site)/auth-actions";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const orgs = user ? await getMyOrganizations(user.id) : [];
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" className="flex items-center gap-3" aria-label="Potomac24 Partner Portal home">
          <Logo className="h-7 w-auto" />
          <span className="hidden border-l border-line pl-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted sm:inline">
            Partner Portal
          </span>
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          <Link href="/submit" data-tip="Send a press release to the editors" className="btn-ghost hidden sm:inline-flex">Submit</Link>
          {user ? (
            <>
              <Link href="/dashboard" data-tip="Your submissions and their status" className="btn-ghost">Dashboard</Link>
              {orgs.length > 0 && <Link href="/org" data-tip="Profile, representatives and privileges" className="btn-ghost hidden md:inline-flex">Organization</Link>}
              {isStaff(user) && <Link href="/admin" data-tip="Review queue and portal settings" className="btn-ghost">Admin</Link>}
              <form action={logoutAction}>
                <button className="btn-ghost" type="submit">Sign out</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/track" data-tip="Check a guest submission with its tracking code" className="btn-ghost hidden sm:inline-flex">Track</Link>
              <Link href="/login" className="btn-ghost">Sign in</Link>
              <Link href="/register" className="btn-primary ml-1 hidden sm:inline-flex">Create account</Link>
            </>
          )}
          <ThemeSwitcher initial={await getTheme()} className="ml-2 hidden md:inline-flex" />
        </nav>
      </div>
    </header>
  );
}

export async function SiteFooter({ flush = false }: { flush?: boolean }) {
  return (
    <footer className={`${flush ? "" : "mt-20"} border-t border-line bg-surface`}>
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted sm:flex-row sm:justify-between">
        <p>© {new Date().getFullYear()} POTOMAC24 LLC · Community. Impact. Entrepreneurship.</p>
        <p>
          Questions? <a className="underline underline-offset-2 hover:text-ink" href="mailto:editor@potomac24.com">editor@potomac24.com</a>
        </p>
        <ThemeSwitcher initial={await getTheme()} className="inline-flex self-start md:hidden" />
      </div>
    </footer>
  );
}
