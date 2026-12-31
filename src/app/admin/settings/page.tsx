import { CircleCheck, CircleX } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { integrations, env } from "@/lib/env";
import { dbKind } from "@/db";
import { activeCloudinary, storageSummary } from "@/lib/storage";
import { PageHeader, Section } from "@/components/ui";

export const metadata = { title: "Integrations" };

const PROVIDER_NAME = { cloudinary: "Cloudinary", r2: "Cloudflare R2", local: "Local disk (demo only)" } as const;

export default async function SettingsPage() {
  await requireAdmin();
  const st = storageSummary();
  const activeAccount = activeCloudinary();
  const account = (slot: "1" | "2") => env.cloudinary.accounts.find((a) => a.slot === slot);
  const accountNote = (slot: "1" | "2") => {
    const a = account(slot);
    if (!a) return "";
    return a === activeAccount ? ` Account "${a.cloudName}" receives new uploads.` : ` Account "${a.cloudName}" keeps its existing files; new uploads go to the other account.`;
  };
  const items: [string, boolean, string, string][] = [
    ["Database: Supabase Postgres", integrations.supabase(), dbKind() === "postgres" ? "Connected through DATABASE_URL." : "Using the embedded demo database in .data/pglite.", "DATABASE_URL"],
    ["Cloudinary account 1 (images)", !!account("1"), `Signed direct uploads from the browser, resized previews for editors.${accountNote("1")}`, "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET"],
    ["Cloudinary account 2 (optional)", !!account("2"), `A second image account. Set CLOUDINARY_ACTIVE to 1 or 2 to choose where new uploads go.${accountNote("2")}`, "CLOUDINARY_2_CLOUD_NAME, CLOUDINARY_2_API_KEY, CLOUDINARY_2_API_SECRET, CLOUDINARY_ACTIVE"],
    ["Cloudflare R2 (video, documents)", integrations.r2(), "Presigned direct uploads; no egress fees. Bucket needs a CORS rule for this portal's origin.", "R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET"],
    ["Public media (published R2 files)", integrations.r2Public(), "Media is copied to a separate public bucket when a submission is published. Without it, R2 links in posts expire after 7 days.", "R2_PUBLIC_BUCKET, R2_PUBLIC_BASE_URL"],
    ["WordPress (potomac24.com)", integrations.wordpress(), `Approved submissions become ${env.wordpress.postStatus} posts through the REST API (application password).`, "WP_URL, WP_USER, WP_APP_PASSWORD"],
    ["Email (Resend)", integrations.email(), "Confirmations, status changes and invitations. Without it, emails are only logged in the Outbox.", "RESEND_API_KEY, EMAIL_FROM"],
    ["Cloudflare Turnstile", integrations.turnstile(), "Bot protection on guest submissions.", "NEXT_PUBLIC_TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY"],
  ];
  return (
    <div>
      <PageHeader kicker="Configuration" title="Integrations" description="Every service is optional. Without keys the portal runs in demo mode. Set the variables in .env.local (locally) or in Vercel's project settings." />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="card divide-y divide-line">
          {items.map(([name, ok, desc, vars]) => (
            <div key={name} className="flex gap-4 p-5">
              {ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-label="Connected" /> : <CircleX className="mt-0.5 size-5 shrink-0 text-slate-300" aria-label="Not connected" />}
              <div>
                <p className="font-semibold">{name} <span className={`ml-1 text-xs font-semibold ${ok ? "text-emerald-700" : "text-muted"}`}>{ok ? "connected" : "not configured"}</span></p>
                <p className="mt-0.5 text-sm text-muted">{desc}</p>
                <p className="mt-1 font-mono text-[11px] text-muted">{vars}</p>
              </div>
            </div>
          ))}
        </div>
        <Section title="Where uploads go now">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Images</dt><dd className="font-medium">{PROVIDER_NAME[st.image]}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Video</dt><dd className="font-medium">{PROVIDER_NAME[st.video]}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Documents</dt><dd className="font-medium">{PROVIDER_NAME[st.document]}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted">Change with STORAGE_IMAGE_PROVIDER, STORAGE_VIDEO_PROVIDER, STORAGE_DOCUMENT_PROVIDER (cloudinary, r2 or local).</p>
        </Section>
      </div>
    </div>
  );
}
