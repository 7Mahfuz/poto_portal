import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MAIN_SITE_URL } from "@/lib/constants";
import { getCurrentUser, getMyOrganizations, isStaff } from "@/lib/auth";
import { getTheme } from "@/lib/theme-server";
import { Logo } from "./ui";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { logoutAction } from "@/app/(site)/auth-actions";

// The same accounts potomac24.com links to in its header.
const SOCIAL_LINKS = [
  { label: "Facebook", href: "https://www.facebook.com/potomac24", path: "M9 8H6v4h3v12h5V12h3.6l.4-4h-4V6.3c0-1 .2-1.3 1.1-1.3H18V0h-3.8C10.6 0 9 1.6 9 4.6V8z" },
  { label: "X", href: "https://x.com/potomac24", path: "M18.9 1.2h3.7l-8 9.2L24 22.8h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9 6.1-6.9zm-1.3 19.4h2L6.5 3.3H4.3l13.3 17.3z" },
  { label: "YouTube", href: "https://www.youtube.com/@potomac24-news", path: "M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.5 15.6V8.4l6.3 3.6-6.3 3.6z" },
  { label: "Instagram", href: "https://www.instagram.com/potomac24_", path: "M7 0h10a7 7 0 0 1 7 7v10a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7V7a7 7 0 0 1 7-7zm0 2.4A4.6 4.6 0 0 0 2.4 7v10A4.6 4.6 0 0 0 7 21.6h10a4.6 4.6 0 0 0 4.6-4.6V7A4.6 4.6 0 0 0 17 2.4H7zm5 3.4a6.2 6.2 0 1 1 0 12.4 6.2 6.2 0 0 1 0-12.4zm0 2.4a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6zm6.4-4.1a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z" },
  { label: "LinkedIn", href: "https://www.linkedin.com/company/potomac24", path: "M.4 8h5v16h-5V8zM2.9 0a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 0 1 0-5.8zM8.6 8h4.8v2.2h.1c.7-1.3 2.3-2.6 4.7-2.6 5 0 5.9 3.3 5.9 7.6V24h-5v-7.8c0-1.9 0-4.2-2.6-4.2s-3 2-3 4.1V24h-5V8z" },
];

export async function SiteHeader() {
  const user = await getCurrentUser();
  const orgs = user ? await getMyOrganizations(user.id) : [];
  return (
    <header className="mx-auto w-full max-w-6xl bg-paper px-5">
      <div className="flex flex-col items-center gap-4 py-5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:py-7">
        <div className="text-center font-condensed lg:justify-self-start lg:text-left">
          <span className="block text-lg font-semibold uppercase text-muted">Partner Portal</span>
          <a href={MAIN_SITE_URL} className="inline-flex items-center gap-1.5 py-1 text-[15px] text-ink hover:text-navy hover:underline">
            <ArrowLeft className="size-4 shrink-0" aria-hidden /> Back to potomac24.com
          </a>
        </div>
        <Link href="/" aria-label="Potomac24 Partner Portal home">
          <Logo className="h-16 w-auto md:h-[100px]" />
        </Link>
        <div className="flex items-center gap-4 lg:justify-self-end">
          <ul className="flex items-center gap-1">
            {SOCIAL_LINKS.map(({ label, href, path }) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Potomac24 on ${label}`} className="flex size-8 items-center justify-center text-ink hover:text-navy">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="size-5" aria-hidden>
                    <path d={path} />
                  </svg>
                </a>
              </li>
            ))}
          </ul>
          <span className="h-6 w-px bg-line" aria-hidden />
          <ThemeSwitcher initial={await getTheme()} className="inline-flex" />
        </div>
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
