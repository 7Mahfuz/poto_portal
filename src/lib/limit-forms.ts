import { LIMIT_FIELDS } from "./limits";
import type { Limits, LimitOverrides } from "@/db/schema";

export function parseTierLimits(form: FormData): Limits {
  const out: Record<string, number | boolean> = {};
  for (const f of LIMIT_FIELDS) {
    if (f.kind === "boolean") out[f.key] = form.get(`lim_${f.key}`) === "on";
    else out[f.key] = Math.max(0, Math.floor(Number(form.get(`lim_${f.key}`) ?? 0)) || 0);
  }
  return out as Limits;
}

export function parseOverrides(form: FormData): LimitOverrides {
  const out: Record<string, number | boolean> = {};
  for (const f of LIMIT_FIELDS) {
    const raw = String(form.get(`ov_${f.key}`) ?? "").trim();
    if (raw === "") continue;
    if (f.kind === "boolean") out[f.key] = raw === "true";
    else if (Number.isFinite(Number(raw))) out[f.key] = Math.max(0, Math.floor(Number(raw)));
  }
  return out as LimitOverrides;
}
