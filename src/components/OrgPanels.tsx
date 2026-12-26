import { and, asc, eq, gt, isNull } from "drizzle-orm";
import type { DB } from "@/db";
import { invitations, memberships, users, type Organization, type User } from "@/db/schema";
import { MEMBER_ROLES } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { Section } from "./ui";
import { CopyButton } from "./SubmitterActions";

type Actions = {
  invite: (f: FormData) => Promise<void>;
  revoke: (f: FormData) => Promise<void>;
  role: (f: FormData) => Promise<void>;
};

/** Representatives + invitations. Shared by the partner's /org page and the admin organization page. */
export async function MembersPanel({ db, org, actor, canManage, maxReps, actions, newInviteToken }: {
  db: DB; org: Organization; actor: User; canManage: boolean; maxReps: number; actions: Actions; newInviteToken?: string;
}) {
  const members = await db
    .select({ u: users, role: memberships.role, since: memberships.createdAt })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.organizationId, org.id))
    .orderBy(asc(memberships.createdAt));
  const pending = await db.query.invitations.findMany({
    where: and(eq(invitations.organizationId, org.id), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())),
  });
  const used = members.length + pending.length;

  return (
    <Section
      title="Authorized representatives"
      description={`${members.length} members${pending.length ? `, ${pending.length} pending` : ""} · limit ${maxReps}`}
    >
      {newInviteToken && (
        <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">Invitation created.</p>
          <p className="mt-1">We emailed the link (see Admin → Outbox in the demo). You can also share it directly; it is shown only once.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="max-w-full truncate rounded bg-surface px-2 py-1 text-xs">/invite/{newInviteToken}</code>
            <CopyButton text={`/invite/${newInviteToken}`} />
          </div>
        </div>
      )}
      <ul className="divide-y divide-line">
        {members.map(({ u, role, since }) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="flex size-9 items-center justify-center rounded-full bg-navy-50 text-xs font-bold text-navy">
              {u.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{u.name} {u.id === actor.id && <span className="font-normal text-muted">(you)</span>}</p>
              <p className="truncate text-xs text-muted">{u.email}{u.jobTitle ? ` · ${u.jobTitle}` : ""} · since {formatDate(since)}</p>
            </div>
            {canManage && u.id !== actor.id ? (
              <form action={actions.role} className="flex items-center gap-2">
                <input type="hidden" name="orgId" value={org.id} />
                <input type="hidden" name="userId" value={u.id} />
                <select name="role" defaultValue={role} className="input w-auto py-1.5 text-xs">
                  {Object.entries(MEMBER_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button className="btn-secondary btn-sm">Save</button>
                <button className="btn-ghost btn-sm text-rose-700" name="remove" value="1" data-tip="Remove this person from the organization">Remove</button>
              </form>
            ) : (
              <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-semibold text-muted ring-1 ring-line">{MEMBER_ROLES[role]}</span>
            )}
          </li>
        ))}
        {pending.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 py-3 opacity-80">
            <span className="flex size-9 items-center justify-center rounded-full border border-dashed border-line text-xs text-muted">?</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{i.email}</p>
              <p className="text-xs text-muted">Invited as {MEMBER_ROLES[i.role]} · expires {formatDate(i.expiresAt)}</p>
            </div>
            {canManage && (
              <form action={actions.revoke}>
                <input type="hidden" name="orgId" value={org.id} />
                <input type="hidden" name="inviteId" value={i.id} />
                <button className="btn-ghost btn-sm" data-tip="Cancel this invitation link">Revoke</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <form action={actions.invite} className="mt-5 grid gap-2 border-t border-line pt-5 sm:grid-cols-[1fr_170px_auto]">
          <input type="hidden" name="orgId" value={org.id} />
          <input name="email" type="email" required className="input" placeholder={org.emailDomain ? `name@${org.emailDomain}` : "name@organization.org"} disabled={used >= maxReps} />
          <select name="role" className="input" defaultValue="representative" disabled={used >= maxReps}>
            {Object.entries(MEMBER_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className="btn-primary" disabled={used >= maxReps}>Invite</button>
          <p className="hint sm:col-span-3">
            {used >= maxReps ? "Representative limit reached. Contact Potomac24 to raise it." : org.emailDomain ? `Only @${org.emailDomain} addresses can be invited.` : "Invitations expire after 14 days."}
          </p>
        </form>
      )}
    </Section>
  );
}
