import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { DB } from "@/db";
import { organizations, submissionFiles, submissionLinks, submissions, users } from "@/db/schema";
import type { AdminRow } from "@/components/AdminSubmissionTable";

const editors = alias(users, "editors");

export async function adminRows(db: DB, where: SQL | undefined, order: "queue" | "recent", limit = 200): Promise<AdminRow[]> {
  const files = sql<number>`(select count(*)::int from ${submissionFiles} f where f.submission_id = ${submissions.id} and f.status = 'uploaded')`;
  const links = sql<number>`(select count(*)::int from ${submissionLinks} l where l.submission_id = ${submissions.id})`;
  const q = db
    .select({ s: submissions, orgName: organizations.name, files, links, editor: editors.name })
    .from(submissions)
    .leftJoin(organizations, eq(organizations.id, submissions.organizationId))
    .leftJoin(editors, eq(editors.id, submissions.assignedEditorId))
    .where(and(sql`${submissions.status} <> 'draft'`, where))
    .orderBy(...(order === "queue" ? [desc(submissions.priority), asc(submissions.submittedAt)] : [desc(submissions.updatedAt)]))
    .limit(limit);
  return q;
}

export { inArray };
