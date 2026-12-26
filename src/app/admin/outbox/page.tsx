import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { integrations } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Email outbox" };

export default async function OutboxPage() {
  await requireStaff();
  const db = await getDb();
  const rows = await db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(150);
  return (
    <div>
      <PageHeader
        kicker="Notifications"
        title="Email outbox"
        description={integrations.email() ? "Emails sent through Resend." : "Email is not connected in this demo. These are the emails the portal would have sent."}
      />
      <div className="space-y-2">
        {rows.length === 0 && <p className="text-sm text-muted">No emails yet.</p>}
        {rows.map((n) => (
          <details key={n.id} className="card group">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-3 text-sm">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${n.status === "sent" ? "bg-emerald-50 text-emerald-800" : n.status === "failed" ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-600"}`}>{n.status}</span>
              <span className="font-semibold">{n.subject}</span>
              <span className="text-muted">→ {n.toEmail}</span>
              <span className="ml-auto text-xs text-muted">{formatDate(n.createdAt, true)}</span>
            </summary>
            <pre className="whitespace-pre-wrap border-t border-line px-5 py-4 font-sans text-sm leading-relaxed text-ink/85">{n.body}</pre>
            {n.error && <p className="px-5 pb-4 text-xs text-rose-700">{n.error}</p>}
          </details>
        ))}
      </div>
    </div>
  );
}
