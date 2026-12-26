import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { notifications } from "@/db/schema";
import { env, integrations } from "./env";

/**
 * Every email is written to the notifications table (Admin → Outbox), then sent
 * through Resend when RESEND_API_KEY is set. Without a key the portal still
 * works and the Outbox shows exactly what would have been sent.
 */
export async function sendEmail(db: DB, to: string, subject: string, body: string, submissionId?: string) {
  const [row] = await db
    .insert(notifications)
    .values({ toEmail: to, subject, body, submissionId: submissionId ?? null })
    .returning({ id: notifications.id });
  if (!integrations.email()) return;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.email.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.email.from, to: [to], subject, text: body }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    await db.update(notifications).set({ status: "sent" }).where(eq(notifications.id, row.id));
  } catch (err) {
    await db
      .update(notifications)
      .set({ status: "failed", error: err instanceof Error ? err.message : String(err) })
      .where(eq(notifications.id, row.id));
  }
}

export const portalUrl = (path: string) => `${env.appUrl.replace(/\/$/, "")}${path}`;
