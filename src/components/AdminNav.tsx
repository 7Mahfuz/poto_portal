"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building, ClipboardList, Gauge, Inbox, LayoutDashboard, Mail, ScrollText, Settings2, SlidersHorizontal, Users } from "lucide-react";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/queue", label: "Review queue", icon: Inbox },
  { href: "/admin/submissions", label: "All submissions", icon: ClipboardList },
  { href: "/admin/organizations", label: "Partner organizations", icon: Building, admin: true },
  { href: "/admin/users", label: "Users", icon: Users, admin: true },
  { href: "/admin/tiers", label: "Access levels & limits", icon: SlidersHorizontal, admin: true },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText, admin: true },
  { href: "/admin/outbox", label: "Email outbox", icon: Mail },
  { href: "/admin/settings", label: "Integrations", icon: Settings2, admin: true },
];

export function AdminNav({ isAdmin, queueCount }: { isAdmin: boolean; queueCount: number }) {
  const path = usePathname();
  return (
    <nav className="space-y-0.5">
      {NAV.filter((n) => !n.admin || isAdmin).map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${active ? "bg-white/12 font-semibold text-white" : "text-white/65 hover:bg-white/6 hover:text-white"}`}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="flex-1">{label}</span>
            {href === "/admin/queue" && queueCount > 0 && (
              <span className="rounded-full bg-brand-red px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">{queueCount}</span>
            )}
          </Link>
        );
      })}
      <div className="pt-4">
        <Link href="/dashboard" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/50 hover:text-white">
          <Gauge className="size-4" aria-hidden /> Contributor view
        </Link>
      </div>
    </nav>
  );
}
