import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { submissionFiles, submissionLinks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getAccess, PortalError } from "@/lib/submissions";
import { formOptions } from "@/lib/form-options";
import { CATEGORIES } from "@/lib/constants";
import { env } from "@/lib/env";
import { thumbUrl } from "@/lib/storage";
import { SubmissionForm, type InitialSubmission } from "@/components/SubmissionForm";
import { PageHeader, Empty } from "@/components/ui";

export const metadata = { title: "Submit a press release" };

export default async function SubmitPage({ searchParams }: { searchParams: Promise<{ id?: string; k?: string }> }) {
  const { id, k } = await searchParams;
  const db = await getDb();
  const user = await getCurrentUser();

  let initial: InitialSubmission | undefined;
  if (id) {
    try {
      const a = await getAccess(db, id, user, k);
      if (!a.canView) throw new PortalError("No access", 403);
      if (!a.canEdit) {
        return (
          <Empty title="This submission can't be edited now" action={<Link className="btn-secondary" href={user ? `/submissions/${id}` : `/track/${a.submission.code}?k=${k}`}>View status</Link>}>
            It is with the editors. You can edit it again if they request changes.
          </Empty>
        );
      }
      const s = a.submission;
      const files = await db.query.submissionFiles.findMany({ where: eq(submissionFiles.submissionId, s.id) });
      const links = await db.query.submissionLinks.findMany({ where: eq(submissionLinks.submissionId, s.id) });
      initial = {
        id: s.id,
        code: s.code,
        organizationId: s.organizationId,
        title: s.title,
        subtitle: s.subtitle,
        category: s.category,
        summary: s.summary,
        body: s.body,
        contactName: s.contactName,
        contactEmail: s.contactEmail,
        contactPhone: s.contactPhone,
        contactOrganization: s.contactOrganization,
        embargoAt: s.embargoAt?.toISOString() ?? null,
        links: links.map((l) => ({ url: l.url, label: l.label })),
        files: await Promise.all(
          files
            .filter((f) => f.status === "uploaded")
            .map(async (f) => ({ id: f.id, filename: f.filename, sizeBytes: f.sizeBytes, kind: f.kind as "image", previewUrl: f.kind === "image" ? await thumbUrl(f) : null })),
        ),
      };
    } catch {
      return <Empty title="Submission not found">Check your link, or <Link className="text-navy underline" href="/submit">start a new submission</Link>.</Empty>;
    }
  }

  // For an existing guest submission the limits are the guest tier.
  const options = await formOptions(db, initial && !user ? null : user);
  const isGuest = !user;

  return (
    <div>
      <PageHeader
        kicker={initial ? `Editing ${initial.code}` : isGuest ? "Guest submission" : "New submission"}
        title={initial ? "Update your submission" : "Submit a press release"}
        description={
          isGuest ? (
            <>
              No account needed. You will get a private link to track your submission.{" "}
              <Link href="/login?next=/submit" className="font-semibold text-navy hover:underline">Sign in</Link> or{" "}
              <Link href="/register?next=/submit" className="font-semibold text-navy hover:underline">create an account</Link> for higher limits, drafts and a dashboard.
            </>
          ) : (
            "Fill in the release and attach media. You can save a draft and come back later."
          )
        }
      />
      <SubmissionForm
        options={options}
        categories={CATEGORIES}
        initial={initial}
        initialGuestToken={!user ? k : undefined}
        isGuest={isGuest}
        defaultContact={user ? { name: user.name, email: user.email } : undefined}
        turnstileSiteKey={env.turnstile.secretKey ? env.turnstile.siteKey : undefined}
      />
    </div>
  );
}
