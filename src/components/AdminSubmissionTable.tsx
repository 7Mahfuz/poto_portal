import Link from "next/link";
import { Paperclip, Link as LinkIcon } from "lucide-react";
import type { Submission } from "@/db/schema";
import { StatusBadge, TypeBadge } from "./ui";
import { formatDate, timeAgo } from "@/lib/format";

export type AdminRow = { s: Submission; orgName: string | null; files: number; links: number; editor: string | null };

export function AdminSubmissionTable({ rows, showWaiting = false }: { rows: AdminRow[]; showWaiting?: boolean }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[760px]">
        <thead className="border-b border-line bg-paper/60">
          <tr>
            <th className="th">Submission</th>
            <th className="th">From</th>
            <th className="th">{showWaiting ? "Waiting" : "Updated"}</th>
            <th className="th">Editor</th>
            <th className="th">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ s, orgName, files, links, editor }) => (
            <tr key={s.id} className={`hover:bg-paper/60 ${s.priority > 0 && showWaiting ? "bg-brand-red/[0.025]" : ""}`}>
              <td className="td max-w-md">
                <Link href={`/admin/submissions/${s.id}`} className="font-semibold text-ink hover:text-navy hover:underline">
                  {s.title || "Untitled"}
                </Link>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="font-mono">{s.code}</span>
                  {s.category && <span>{s.category}</span>}
                  {files > 0 && <span className="inline-flex items-center gap-1"><Paperclip className="size-3" aria-hidden />{files}</span>}
                  {links > 0 && <span className="inline-flex items-center gap-1"><LinkIcon className="size-3" aria-hidden />{links}</span>}
                </p>
              </td>
              <td className="td">
                <TypeBadge type={s.submitterType} priority={s.priority} />
                <p className="mt-1 max-w-56 truncate text-xs text-muted">{orgName ?? s.contactOrganization ?? s.contactName}</p>
              </td>
              <td className="td whitespace-nowrap text-muted" data-tip={formatDate(s.submittedAt ?? s.updatedAt, true)}>
                {timeAgo(showWaiting ? s.submittedAt : s.updatedAt)}
              </td>
              <td className="td text-xs text-muted">{editor ?? "—"}</td>
              <td className="td"><StatusBadge status={s.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
