import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MAIN_SITE_URL } from "@/lib/constants";
import { getCurrentUser, getMyOrganizations, isStaff } from "@/lib/auth";
import { getTheme } from "@/lib/theme-server";
import { Logo } from "./ui";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { logoutAction } from "@/app/(site)/auth-actions";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const orgs = user ? await getMyOrganizations(user.id) : [];
  return (
    <header className="mx-auto w-full max-w-6xl bg-paper px-5">
      <div className="grid grid-cols-[1fr_auto] items-center gap-4 py-5 md:grid-cols-[1fr_auto_1fr]">
        <div className="col-span-2 font-condensed md:col-span-1">
          <span className="hidden text-lg font-semibold uppercase text-muted md:block">Partner Portal</span>
          <a href={MAIN_SITE_URL} className="inline-flex items-center gap-1.5 py-1 text-[15px] text-ink hover:text-navy hover:underline">
            <ArrowLeft className="size-4 shrink-0" aria-hidden /> Back to potomac24.com
          </a>
        </div>
        <Link href="/" aria-label="Potomac24 Partner Portal home">
          <Logo className="h-12 w-auto md:h-20" />
        </Link>
        <ThemeSwitcher initial={await getTheme()} className="inline-flex justify-self-end" />
      </div>
      <nav aria-label="Main" className="site-menu">
        <span><Link href="/submit" data-tip="Send a press release to the editors" className="site-menu-link">Submit</Link></span>
        {user ? (
          <>
            <span><Link href="/dashboard" data-tip="Your submissions and their status" className="site-menu-link">Dashboard</Link></span>
            {orgs.length > 0 && <span><Link href="/org" data-tip="Profile, representatives and privileges" className="site-menu-link">Organization</Link></span>}
            {isStaff(user) && <span><Link href="/admin" data-tip="Review queue and portal settings" className="site-menu-link">Admin</Link></span>}
            <form action={logoutAction}>
              <button className="site-menu-link" type="submit">Sign out</button>
            </form>
          </>
        ) : (
          <>
            <span><Link href="/track" data-tip="Check a guest submission with its tracking code" className="site-menu-link">Track</Link></span>
            <span><Link href="/login" className="site-menu-link">Sign in</Link></span>
            <span><Link href="/register" className="site-menu-link">Create account</Link></span>
          </>
        )}
      </nav>
    </header>
  );
}

export function SiteFooter({ flush = false }: { flush?: boolean }) {
  return (
    <footer className={`${flush ? "bg-paper" : "mt-20"} mx-auto w-full max-w-6xl px-5`}>
      <div className="flex flex-col gap-3 border-t-4 border-line/40 py-8 font-condensed text-[15px] font-normal text-ink sm:flex-row sm:justify-between">
        <p>© {new Date().getFullYear()} POTOMAC24 LLC · Community. Impact. Entrepreneurship.</p>
        <p>
          Questions? <a className="font-bold hover:text-navy" href="mailto:editor@potomac24.com">editor@potomac24.com</a>
        </p>
      </div>
    </footer>
  );
}
