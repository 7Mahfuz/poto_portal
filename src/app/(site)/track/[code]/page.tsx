import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { submissions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getAccess } from "@/lib/submissions";
import { SubmissionView } from "@/components/SubmissionView";
import { CopyButton } from "@/components/SubmitterActions";
import { Empty, PageHeader } from "@/components/ui";
import { CircleCheck } from "lucide-react";

export const metadata = { title: "Track submission" };

/** Guest status page. Access requires the private key (k) from the submission link. */
export default async function TrackPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ k?: string; new?: string }> }) {
  const { code } = await params;
  const { k, new: isNew } = await searchParams;
  const db = await getDb();
  const s = await db.query.submissions.findFirst({ where: eq(submissions.code, code.toUpperCase()) });
  const user = await getCurrentUser();
  const a = s ? await getAccess(db, s.id, user, k) : null;
  if (!s || !a?.canView) {
    return (
      <Empty title="We couldn't open this submission">
        Use the full private link from your confirmation email. Signed-in contributors can find their submissions on the dashboard.
      </Empty>
    );
  }
  const link = `/track/${s.code}?k=${k}`;
  return (
    <div>
      {isNew && (
        <div className="card mb-8 border-emerald-200 bg-emerald-50/70 p-6">
          <p className="flex items-center gap-2 font-serif text-xl font-bold text-emerald-900">
            <CircleCheck className="size-5" aria-hidden /> Thank you. Your submission is with our editors.
          </p>
          <p className="mt-2 text-sm text-emerald-900/80">
            Tracking code <strong className="font-mono">{s.code}</strong>. Save this private link: it is the only way to check the status, reply to editors and edit your submission without an account. We also emailed it to {s.contactEmail}.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="max-w-full truncate rounded bg-surface px-2 py-1 text-xs">{link}</code>
            <CopyButton text={link} />
          </div>
        </div>
      )}
      <PageHeader kicker={s.code} title="Submission status" />
      <SubmissionView db={db} submission={s} canEdit={a.canEdit} guestToken={a.viaGuestToken ? k : undefined} editHref={`/submit?id=${s.id}&k=${encodeURIComponent(k ?? "")}`} />
    </div>
  );
}
