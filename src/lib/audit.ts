import type { DB } from "@/db";
import { auditLog, type User } from "@/db/schema";

export async function audit(
  db: DB,
  actor: User | null | { label: string },
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {},
) {
  const isUser = actor && "id" in actor;
  await db.insert(auditLog).values({
    actorUserId: isUser ? actor.id : null,
    actorLabel: isUser ? `${actor.name} <${actor.email}>` : actor?.label ?? "System",
    action,
    entityType,
    entityId,
    details,
  });
}
