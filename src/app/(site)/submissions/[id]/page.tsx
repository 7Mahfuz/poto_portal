import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { getAccess } from "@/lib/submissions";
import { SubmissionView } from "@/components/SubmissionView";
import { Flash, PageHeader } from "@/components/ui";

export default async function MySubmissionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ flash?: string }> }) {
  const { id } = await params;
  const { flash } = await searchParams;
  const user = await requireUser(`/submissions/${id}`);
  const db = await getDb();
  const a = await getAccess(db, id, user).catch(() => null);
  if (!a || !a.canView) notFound();
  return (
    <div>
      <Flash message={flash} />
      <PageHeader
        kicker={a.submission.code}
        title="Submission status"
        actions={<Link href="/dashboard" className="btn-secondary">Back to dashboard</Link>}
      />
      <SubmissionView db={db} submission={a.submission} canEdit={a.canEdit} editHref={`/submit?id=${id}`} />
    </div>
  );
}
