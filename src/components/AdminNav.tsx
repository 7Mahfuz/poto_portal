"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Building, ClipboardList, Gauge, Inbox, LayoutDashboard, Mail, ScrollText, Settings2, SlidersHorizontal, Users } from "lucide-react";
import { MAIN_SITE_URL } from "@/lib/constants";

const NAV = [
  { href: "/admin", tip: "Counts and recent activity", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/queue", tip: "Submissions waiting for a decision, priority first", label: "Review queue", icon: Inbox },
  { href: "/admin/submissions", tip: "Search every submission, any status", label: "All submissions", icon: ClipboardList },
  { href: "/admin/organizations", tip: "Add partners, verify them and set their limits", label: "Partner organizations", icon: Building, admin: true },
  { href: "/admin/users", tip: "Roles, accounts and personal limits", label: "Users", icon: Users, admin: true },
  { href: "/admin/tiers", tip: "Default limits for guests, community and partners", label: "Access levels & limits", icon: SlidersHorizontal, admin: true },
  { href: "/admin/audit", tip: "Who changed what, and when", label: "Audit log", icon: ScrollText, admin: true },
  { href: "/admin/outbox", tip: "Every email the portal has sent or logged", label: "Email outbox", icon: Mail },
  { href: "/admin/settings", tip: "Which outside services are connected", label: "Integrations", icon: Settings2, admin: true },
];

export function AdminNav({ isAdmin, queueCount }: { isAdmin: boolean; queueCount: number }) {
  const path = usePathname();
  return (
    <nav className="space-y-0.5">
      {NAV.filter((n) => !n.admin || isAdmin).map(({ href, tip, label, icon: Icon, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            data-tip={tip}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${active ? "bg-white/12 font-semibold text-white" : "text-white/65 hover:bg-white/6 hover:text-white"}`}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="flex-1">{label}</span>
            {href === "/admin/queue" && queueCount > 0 && (
              <span className="bg-brand-red px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">{queueCount}</span>
            )}
          </Link>
        );
      })}
      <div className="pt-4">
        <Link href="/dashboard" data-tip="See the portal as a submitter does" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/50 hover:text-white">
          <Gauge className="size-4" aria-hidden /> Contributor view
        </Link>
        <a href={MAIN_SITE_URL} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/50 hover:text-white">
          <ArrowLeft className="size-4" aria-hidden /> Back to potomac24.com
        </a>
      </div>
    </nav>
  );
}
