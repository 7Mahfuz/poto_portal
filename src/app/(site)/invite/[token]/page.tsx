import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { invitations, organizations, users } from "@/db/schema";
import { sha256 } from "@/lib/tokens";
import { getCurrentUser } from "@/lib/auth";
import { AcceptInviteForm } from "@/components/AuthForms";
import { MEMBER_ROLES, ORG_TYPES } from "@/lib/constants";
import { Empty } from "@/components/ui";
import { BadgeCheck } from "lucide-react";

export const metadata = { title: "Partner invitation" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const inv = await db.query.invitations.findFirst({
    where: and(eq(invitations.tokenHash, sha256(token)), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())),
  });
  if (!inv) return <Empty title="This invitation is no longer valid">It may have expired, been revoked or already been used. Ask your organization&apos;s owner for a new one.</Empty>;
  const org = await db.query.organizations.findFirst({ where: eq(organizations.id, inv.organizationId) });
  const current = await getCurrentUser();
  const existing = await db.query.users.findFirst({ where: eq(sql`lower(${users.email})`, inv.email.toLowerCase()) });
  const signedInAsInvitee = current && current.email.toLowerCase() === inv.email.toLowerCase();

  return (
    <div className="mx-auto max-w-lg">
      <div className="card p-8">
        <p className="kicker mb-2">Ecosystem Partner invitation</p>
        <h1 className="font-serif text-2xl font-bold">Join {org?.name}</h1>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
          <BadgeCheck className="size-4 text-navy" aria-hidden /> Verified partner · {ORG_TYPES[org?.type ?? "other"]} · role: {MEMBER_ROLES[inv.role]}
        </p>
        <div className="mt-6">
          {existing && !signedInAsInvitee ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              An account for <strong>{inv.email}</strong> already exists. <a className="font-semibold underline" href={`/login?next=/invite/${token}`}>Sign in</a> with it, then you can accept.
            </p>
          ) : (
            <AcceptInviteForm token={token} email={inv.email} needsPassword={!signedInAsInvitee} defaultName={current?.name} />
          )}
        </div>
      </div>
    </div>
  );
}
