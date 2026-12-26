import { LIMIT_FIELDS } from "@/lib/limits";
import { InfoTip } from "./ui";
import type { Limits, LimitOverrides } from "@/db/schema";

const LIMIT_TIP: Record<keyof Limits, string> = {
  maxFileMb: "The largest single file that can be uploaded",
  maxFilesPerSubmission: "How many files one submission can carry",
  maxTotalMbPerSubmission: "All files in one submission added together",
  submissionsPerMonth: "How many releases can be sent each month",
  allowImages: "JPG, PNG, WebP and similar",
  allowVideos: "Direct video upload. When off, videos go in as cloud links",
  allowDocuments: "The original release as PDF or Word",
  cloudLinksAllowed: "Links to large media kept in the submitter's own drive",
  maxCloudLinks: "How many drive links one submission can carry",
  priorityReview: "Places submissions ahead of others in the review queue",
  maxRepresentatives: "How many people can act for the organization, including pending invitations",
};

/** Full limit set (tiers). Field names: lim_<key>. */
export function TierLimitFields({ limits }: { limits: Limits }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {LIMIT_FIELDS.map((f) => (
        <label key={f.key} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm">
          <span>{f.label} <InfoTip text={LIMIT_TIP[f.key]} /></span>
          {f.kind === "boolean" ? (
            <input type="checkbox" name={`lim_${f.key}`} defaultChecked={!!limits[f.key]} className="size-4 accent-[var(--color-navy)]" />
          ) : (
            <span className="flex items-center gap-1.5">
              <input type="number" min={0} name={`lim_${f.key}`} defaultValue={Number(limits[f.key])} className="input w-24 py-1.5 text-right" required />
              {f.unit && <span className="w-6 text-xs text-muted">{f.unit}</span>}
            </span>
          )}
        </label>
      ))}
    </div>
  );
}

/** Partial overrides (organizations, users). Empty = inherit. Field names: ov_<key>. */
export function OverrideFields({ base, overrides, baseLabel }: { base: Limits; overrides: LimitOverrides; baseLabel: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <table className="w-full text-sm">
        <thead className="bg-paper/70">
          <tr><th className="th">Privilege</th><th className="th">{baseLabel}</th><th className="th">Override <InfoTip text="Leave empty to inherit the value on the left" /></th></tr>
        </thead>
        <tbody className="divide-y divide-line">
          {LIMIT_FIELDS.map((f) => {
            const ov = overrides[f.key];
            const baseVal = f.kind === "boolean" ? (base[f.key] ? "Yes" : "No") : `${base[f.key]}${f.unit ? ` ${f.unit}` : ""}`;
            return (
              <tr key={f.key} className={ov !== undefined ? "bg-amber-50/50" : ""}>
                <td className="td py-2">{f.label} <InfoTip text={LIMIT_TIP[f.key]} /></td>
                <td className="td py-2 tabular-nums text-muted">{baseVal}</td>
                <td className="td py-2">
                  {f.kind === "boolean" ? (
                    <select name={`ov_${f.key}`} defaultValue={ov === undefined ? "" : String(ov)} className="input w-32 py-1.5">
                      <option value="">Inherit</option>
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  ) : (
                    <input type="number" min={0} name={`ov_${f.key}`} defaultValue={ov === undefined ? "" : Number(ov)} placeholder="Inherit" className="input w-32 py-1.5" />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
