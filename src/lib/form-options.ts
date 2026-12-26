import type { DB } from "@/db";
import type { User } from "@/db/schema";
import { resolveContext } from "./limits";
import { getMyOrganizations } from "./auth";
import type { ContextOption } from "@/components/SubmissionForm";

/** The "submit as" choices for the form: personal/guest plus each organization the user represents. */
export async function formOptions(db: DB, user: User | null): Promise<ContextOption[]> {
  if (!user) {
    const c = await resolveContext(db, null, null);
    return [{ key: "", label: "Guest", tierName: c.tierName, submitterType: "guest", limits: c.limits }];
  }
  const personal = await resolveContext(db, user, null);
  const opts: ContextOption[] = [];
  for (const { org } of await getMyOrganizations(user.id)) {
    if (org.status !== "active") continue;
    const c = await resolveContext(db, user, org.id);
    opts.push({ key: org.id, label: org.name, tierName: c.tierName, submitterType: "partner", limits: c.limits });
  }
  opts.push({ key: "", label: "Myself", tierName: personal.tierName, submitterType: personal.submitterType, limits: personal.limits });
  return opts;
}
