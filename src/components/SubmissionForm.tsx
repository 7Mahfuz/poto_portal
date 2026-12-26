"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { CloudUpload, File as FileIcon, Image as ImageIcon, Link as LinkIcon, LoaderCircle, Plus, Trash, Video, CircleCheck, CircleX, BadgeCheck } from "lucide-react";
import { InfoTip } from "./ui";
import type { Limits } from "@/db/schema";

type Kind = "image" | "video" | "document";

export type ContextOption = {
  key: string; // "" = personal / guest, otherwise organization id
  label: string;
  tierName: string;
  submitterType: "guest" | "community" | "partner";
  limits: Limits;
};

export type InitialSubmission = {
  id: string;
  code: string;
  organizationId: string | null;
  title: string;
  subtitle: string | null;
  category: string | null;
  summary: string;
  body: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  contactOrganization: string | null;
  embargoAt: string | null;
  links: { url: string; label: string | null }[];
  files: { id: string; filename: string; sizeBytes: number; kind: Kind; previewUrl: string | null }[];
};

type UploadItem = {
  localId: string;
  name: string;
  size: number;
  kind: Kind | null;
  file?: File;
  serverId?: string;
  status: "queued" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
  previewUrl?: string | null;
};

const MB = 1024 * 1024;
const fmt = (n: number) => (n >= MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function kindOf(f: File): Kind | null {
  const t = f.type.toLowerCase();
  const ext = f.name.toLowerCase().split(".").pop() ?? "";
  if (t.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif", "heic"].includes(ext)) return "image";
  if (t.startsWith("video/") || ["mp4", "mov", "webm", "m4v"].includes(ext)) return "video";
  if (["pdf", "doc", "docx", "txt", "rtf"].includes(ext)) return "document";
  return null;
}

function linkProvider(url: string): string | null {
  try {
    const h = new URL(url).hostname.toLowerCase();
    if (h === "drive.google.com" || h === "docs.google.com") return "Google Drive";
    if (h === "onedrive.live.com" || h === "1drv.ms" || h.endsWith(".sharepoint.com")) return "OneDrive";
    if (h === "dropbox.com" || h === "www.dropbox.com" || h === "db.tt") return "Dropbox";
  } catch {}
  return null;
}

function xhrUpload(
  ticket: { method: string; url: string; headers?: Record<string, string>; fields?: Record<string, string> },
  file: File,
  onProgress: (p: number) => void,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(ticket.method, ticket.url);
    for (const [k, v] of Object.entries(ticket.headers ?? {})) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(xhr.responseText ? JSON.parse(xhr.responseText) : {});
        } catch {
          resolve({});
        }
      } else reject(new Error(xhr.status === 413 ? "File is larger than allowed." : `Upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("Network error during upload. Check storage CORS settings."));
    if (ticket.fields) {
      const fd = new FormData();
      for (const [k, v] of Object.entries(ticket.fields)) fd.append(k, v);
      fd.append("file", file);
      xhr.send(fd);
    } else xhr.send(file);
  });
}

export function SubmissionForm({
  options,
  categories,
  initial,
  initialGuestToken,
  isGuest,
  defaultContact,
  turnstileSiteKey,
}: {
  options: ContextOption[];
  categories: string[];
  initial?: InitialSubmission;
  initialGuestToken?: string;
  isGuest: boolean;
  defaultContact?: { name: string; email: string; organization?: string };
  turnstileSiteKey?: string;
}) {
  const router = useRouter();
  const [ctxKey, setCtxKey] = useState(initial?.organizationId ?? (options.find((o) => o.submitterType === "partner")?.key ?? options[0]?.key ?? ""));
  const ctx = options.find((o) => o.key === ctxKey) ?? options[0];
  const L = ctx.limits;

  const [f, setF] = useState({
    title: initial?.title ?? "",
    subtitle: initial?.subtitle ?? "",
    category: initial?.category ?? "",
    summary: initial?.summary ?? "",
    body: initial?.body ?? "",
    contactName: initial?.contactName ?? defaultContact?.name ?? "",
    contactEmail: initial?.contactEmail ?? defaultContact?.email ?? "",
    contactPhone: initial?.contactPhone ?? "",
    contactOrganization: initial?.contactOrganization ?? defaultContact?.organization ?? "",
    embargoAt: initial?.embargoAt ? initial.embargoAt.slice(0, 16) : "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  const [links, setLinks] = useState<{ url: string; label: string }[]>(
    initial?.links.length ? initial.links.map((l) => ({ url: l.url, label: l.label ?? "" })) : [],
  );
  const [items, setItems] = useState<UploadItem[]>(
    (initial?.files ?? []).map((x) => ({
      localId: x.id,
      serverId: x.id,
      name: x.filename,
      size: x.sizeBytes,
      kind: x.kind,
      status: "done",
      progress: 1,
      previewUrl: x.previewUrl,
    })),
  );
  const [submissionId, setSubmissionId] = useState<string | null>(initial?.id ?? null);
  const [guestToken, setGuestToken] = useState<string | null>(initialGuestToken ?? null);
  const [busy, setBusy] = useState<null | "draft" | "submit">(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const totalBytes = items.filter((i) => i.status !== "error").reduce((a, i) => a + i.size, 0);
  const allowedKinds = useMemo(
    () => [L.allowImages && "images", L.allowVideos && "video", L.allowDocuments && "PDF/Word documents"].filter(Boolean).join(", "),
    [L],
  );

  function validateFile(file: File, current: UploadItem[]): string | null {
    const kind = kindOf(file);
    if (!kind) return "File type not accepted.";
    if (kind === "image" && !L.allowImages) return "Image uploads are not enabled for you.";
    if (kind === "video" && !L.allowVideos) return "Video uploads are for verified partners. Share video with a cloud link below.";
    if (kind === "document" && !L.allowDocuments) return "Document uploads are not enabled for you.";
    if (file.size > L.maxFileMb * MB) return `Over your ${L.maxFileMb} MB per-file limit. Use a cloud link instead.`;
    const active = current.filter((i) => i.status !== "error");
    if (active.length >= L.maxFilesPerSubmission) return `Max ${L.maxFilesPerSubmission} files per submission.`;
    const total = active.reduce((a, i) => a + i.size, 0);
    if (total + file.size > L.maxTotalMbPerSubmission * MB) return `Over your ${L.maxTotalMbPerSubmission} MB total. Use a cloud link instead.`;
    return null;
  }

  function addFiles(list: FileList | File[]) {
    // Copy now: the input is cleared right after this call, which empties a live FileList.
    const picked = Array.from(list);
    setItems((cur) => {
      const next = [...cur];
      for (const file of picked) {
        const err = validateFile(file, next);
        next.push({
          localId: crypto.randomUUID(),
          name: file.name,
          size: file.size,
          kind: kindOf(file),
          file,
          status: err ? "error" : "queued",
          progress: 0,
          error: err ?? undefined,
          previewUrl: kindOf(file) === "image" ? URL.createObjectURL(file) : null,
        });
      }
      return next;
    });
  }

  async function removeItem(it: UploadItem) {
    if (it.serverId) {
      const res = await fetch(`/api/files/${it.serverId}`, { method: "DELETE", headers: guestToken ? { "x-guest-token": guestToken } : {} });
      if (!res.ok) {
        setError((await res.json().catch(() => ({}))).error ?? "Could not remove file.");
        return;
      }
    }
    setItems((cur) => cur.filter((x) => x.localId !== it.localId));
  }

  const headers = (tok: string | null): HeadersInit => ({ "Content-Type": "application/json", ...(tok ? { "x-guest-token": tok } : {}) });

  async function api<T>(url: string, body: unknown, tok: string | null): Promise<T> {
    const res = await fetch(url, { method: "POST", headers: headers(tok), body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
    return data as T;
  }

  async function run(mode: "draft" | "submit") {
    setError(null);
    setSavedNote(null);
    setBusy(mode);
    try {
      let tok = guestToken;
      const turnstileToken =
        (document.querySelector('[name="cf-turnstile-response"]') as HTMLInputElement | null)?.value ?? null;
      const saved = await api<{ id: string; code: string; guestToken?: string }>(
        "/api/submissions",
        {
          id: submissionId,
          organizationId: ctx.submitterType === "partner" && ctx.key ? ctx.key : null,
          ...f,
          embargoAt: f.embargoAt ? new Date(f.embargoAt).toISOString() : null,
          links: links.filter((l) => l.url.trim()),
          turnstileToken,
        },
        tok,
      );
      if (saved.guestToken) {
        tok = saved.guestToken;
        setGuestToken(tok);
      }
      setSubmissionId(saved.id);

      // Upload queued files directly to storage.
      for (const it of items) {
        if (it.status !== "queued" || !it.file) continue;
        const update = (patch: Partial<UploadItem>) => setItems((cur) => cur.map((x) => (x.localId === it.localId ? { ...x, ...patch } : x)));
        update({ status: "uploading", progress: 0 });
        try {
          const signed = await api<{ fileId: string; provider: string; ticket: { method: string; url: string; headers?: Record<string, string>; fields?: Record<string, string> } }>(
            `/api/submissions/${saved.id}/files`,
            { name: it.file.name, size: it.file.size, type: it.file.type || "application/octet-stream" },
            tok,
          );
          const result = await xhrUpload(signed.ticket, it.file, (p) => update({ progress: p }));
          const done = await api<{ id: string; previewUrl: string }>(
            `/api/files/${signed.fileId}/complete`,
            signed.provider === "cloudinary" ? { cloudinary: result } : {},
            tok,
          );
          update({ status: "done", progress: 1, serverId: done.id, file: undefined, previewUrl: it.kind === "image" ? done.previewUrl : null });
        } catch (e) {
          update({ status: "error", error: e instanceof Error ? e.message : "Upload failed" });
          throw new Error(`"${it.name}" could not be uploaded: ${e instanceof Error ? e.message : "error"}`);
        }
      }

      if (mode === "draft") {
        setSavedNote(`Draft saved (${saved.code}).`);
        if (!isGuest) router.replace(`/submit?id=${saved.id}`, { scroll: false });
        return;
      }
      const sent = await api<{ id: string; code: string }>(`/api/submissions/${saved.id}/submit`, {}, tok);
      if (isGuest && tok) router.push(`/track/${sent.code}?k=${encodeURIComponent(tok)}&new=1`);
      else router.push(`/submissions/${sent.id}?flash=${encodeURIComponent("Submitted for editorial review.")}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(null);
    }
  }

  // Keep guests from losing a long form by accident.
  useEffect(() => {
    const dirty = f.body.length > 50 && !busy;
    const h = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [f.body, busy]);

  const ctxLocked = !!initial; // organization cannot change after the draft exists

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          void run("submit");
        }}
      >
        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </p>
        )}
        {savedNote && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{savedNote}</p>}

        {options.length > 1 && (
          <fieldset className="card p-5">
            <legend className="sr-only">Submit as</legend>
            <p className="label">Submit as</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {options.map((o) => (
                <label
                  key={o.key}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition ${
                    ctxKey === o.key ? "border-navy bg-navy-50" : "border-line hover:border-navy/30"
                  } ${ctxLocked && ctxKey !== o.key ? "pointer-events-none opacity-40" : ""}`}
                >
                  <input type="radio" name="ctx" className="mt-1 accent-[var(--color-navy)]" checked={ctxKey === o.key} disabled={ctxLocked} onChange={() => setCtxKey(o.key)} />
                  <span>
                    <span className="flex items-center gap-1.5 font-semibold">
                      {o.submitterType === "partner" && <BadgeCheck className="size-4 text-navy" aria-hidden />} {o.label}
                    </span>
                    <span className="text-xs text-muted">{o.tierName}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <section className="card space-y-5 p-6">
          <h2 className="font-serif text-lg font-bold">Press release</h2>
          <div>
            <label className="label" htmlFor="title">Headline</label>
            <input id="title" className="input text-base font-semibold" value={f.title} onChange={set("title")} maxLength={200} required placeholder="Company raises $3M to expand manufacturing in Baltimore" />
          </div>
          <div>
            <label className="label" htmlFor="subtitle">Subheadline <span className="font-normal text-muted">(optional)</span></label>
            <input id="subtitle" className="input" value={f.subtitle} onChange={set("subtitle")} maxLength={300} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="category">Category</label>
              <select id="category" className="input" value={f.category} onChange={set("category")}>
                <option value="">Choose…</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="embargo">Embargo until <span className="font-normal text-muted">(optional)</span> <InfoTip text="Editors will not publish before this date and time" /></label>
              <input id="embargo" type="datetime-local" className="input" value={f.embargoAt} onChange={set("embargoAt")} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="summary">Summary</label>
            <textarea id="summary" className="input min-h-20" value={f.summary} onChange={set("summary")} maxLength={600} required placeholder="One or two sentences: who, what, when, where." />
            <p className="hint">{f.summary.length}/600</p>
          </div>
          <div>
            <label className="label" htmlFor="body">Full press release</label>
            <textarea id="body" className="input min-h-72 font-serif text-[15px] leading-7" value={f.body} onChange={set("body")} required placeholder={"CITY — Opening paragraph…\n\nSecond paragraph…\n\nAbout the organization…"} />
            <p className="hint">Paste plain text. Leave a blank line between paragraphs. You can also attach the original as PDF or Word.</p>
          </div>
        </section>

        <section className="card space-y-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-serif text-lg font-bold">Images, video and documents</h2>
              <p className="mt-1 text-sm text-muted">Allowed: {allowedKinds || "none"}. Up to {L.maxFileMb} MB per file, {L.maxFilesPerSubmission} files, {L.maxTotalMbPerSubmission} MB in total.</p>
            </div>
            <span className="shrink-0 rounded-full bg-navy-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-navy">
              {fmt(totalBytes)} / {L.maxTotalMbPerSubmission} MB
            </span>
          </div>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${dragOver ? "border-navy bg-navy-50" : "border-line bg-paper"}`}
          >
            <CloudUpload className="mb-2 size-7 text-navy" aria-hidden />
            <p className="text-sm font-medium">Drag files here, or</p>
            <button type="button" className="btn-secondary btn-sm mt-2" onClick={() => fileInput.current?.click()}>
              Choose files
            </button>
            <input ref={fileInput} type="file" multiple hidden accept=".jpg,.jpeg,.png,.webp,.gif,.heic,.mp4,.mov,.webm,.m4v,.pdf,.doc,.docx,.txt,.rtf" onChange={(e) => e.target.files && (addFiles(e.target.files), (e.target.value = ""))} />
          </div>
          {items.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {items.map((it) => (
                <li key={it.localId} className="flex items-center gap-3 p-3">
                  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-paper text-muted">
                    {it.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.previewUrl} alt="" className="size-full object-cover" />
                    ) : it.kind === "video" ? (
                      <Video className="size-5" aria-hidden />
                    ) : it.kind === "image" ? (
                      <ImageIcon className="size-5" aria-hidden />
                    ) : (
                      <FileIcon className="size-5" aria-hidden />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{it.name}</p>
                    <p className={`text-xs ${it.status === "error" ? "text-rose-700" : "text-muted"}`}>
                      {it.status === "error" ? it.error : `${fmt(it.size)} · ${it.status === "done" ? "Uploaded" : it.status === "uploading" ? `Uploading ${Math.round(it.progress * 100)}%` : "Ready to upload"}`}
                    </p>
                    {it.status === "uploading" && (
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                        <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(it.progress * 100)}%` }} />
                      </div>
                    )}
                  </div>
                  {it.status === "done" && <CircleCheck className="size-4 text-emerald-600" aria-label="Uploaded" data-tip="Uploaded" />}
                  {it.status === "error" && <CircleX className="size-4 text-rose-600" aria-label="Error" />}
                  <button type="button" className="btn-ghost btn-sm" onClick={() => removeItem(it)} disabled={it.status === "uploading"} aria-label={`Remove ${it.name}`} data-tip="Remove this file">
                    <Trash className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card space-y-4 p-6">
          <div>
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold">
              <LinkIcon className="size-4 text-navy" aria-hidden /> Large files and media collections
            </h2>
            <p className="mt-1 text-sm text-muted">
              Share a Google Drive, OneDrive or Dropbox link (set to &quot;Anyone with the link can view&quot;).{" "}
              {L.cloudLinksAllowed ? `Up to ${L.maxCloudLinks} links.` : "Not enabled for your account."}
            </p>
          </div>
          {links.map((l, i) => {
            const p = l.url ? linkProvider(l.url) : null;
            return (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_220px_auto]">
                <div>
                  <input className="input" placeholder="https://drive.google.com/…" value={l.url} onChange={(e) => setLinks((cur) => cur.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
                  {l.url && <p className={`hint ${p ? "text-emerald-700" : "text-rose-700"}`}>{p ? `✓ ${p}` : "Only Google Drive, OneDrive or Dropbox links"}</p>}
                </div>
                <input className="input" placeholder="What is in it? (e.g. 40 event photos)" value={l.label} onChange={(e) => setLinks((cur) => cur.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <button type="button" className="btn-ghost" onClick={() => setLinks((cur) => cur.filter((_, j) => j !== i))} aria-label="Remove link" data-tip="Remove this link">
                  <Trash className="size-4" aria-hidden />
                </button>
              </div>
            );
          })}
          {L.cloudLinksAllowed && links.length < L.maxCloudLinks && (
            <button type="button" className="btn-secondary btn-sm" onClick={() => setLinks((c) => [...c, { url: "", label: "" }])}>
              <Plus className="size-4" aria-hidden /> Add a link
            </button>
          )}
        </section>

        <section className="card space-y-5 p-6">
          <h2 className="font-serif text-lg font-bold">Media contact</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="cname">Name</label>
              <input id="cname" className="input" value={f.contactName} onChange={set("contactName")} required autoComplete="name" />
            </div>
            <div>
              <label className="label" htmlFor="cemail">Email</label>
              <input id="cemail" type="email" className="input" value={f.contactEmail} onChange={set("contactEmail")} required autoComplete="email" />
            </div>
            <div>
              <label className="label" htmlFor="cphone">Phone <span className="font-normal text-muted">(optional)</span></label>
              <input id="cphone" className="input" value={f.contactPhone} onChange={set("contactPhone")} autoComplete="tel" />
            </div>
            {ctx.submitterType !== "partner" && (
              <div>
                <label className="label" htmlFor="corg">Company or organization <span className="font-normal text-muted">(optional)</span></label>
                <input id="corg" className="input" value={f.contactOrganization} onChange={set("contactOrganization")} autoComplete="organization" />
              </div>
            )}
          </div>
        </section>

        {isGuest && turnstileSiteKey && !submissionId && (
          <>
            <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
            <div className="cf-turnstile" data-sitekey={turnstileSiteKey} />
          </>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary px-6 py-3" disabled={!!busy}>
            {busy === "submit" && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {initial && initial.id ? "Submit for review" : "Submit for editorial review"}
          </button>
          {!isGuest && (
            <button type="button" className="btn-secondary px-5 py-3" disabled={!!busy} data-tip="Keep it private and finish later" onClick={() => run("draft")}>
              {busy === "draft" && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
              Save draft
            </button>
          )}
          <p className="text-xs text-muted">By submitting you confirm you have the right to share this content and the media you upload.</p>
        </div>
      </form>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="card p-5">
          <p className="kicker mb-1">Your limits</p>
          <p className="mb-4 flex items-center gap-1.5 font-semibold">
            {ctx.submitterType === "partner" && <BadgeCheck className="size-4 text-navy" aria-hidden />}
            {ctx.tierName}
          </p>
          <dl className="space-y-2 text-sm">
            <Row k="Per file" v={`${L.maxFileMb} MB`} />
            <Row k="Files per submission" v={L.maxFilesPerSubmission} />
            <Row k="Total per submission" v={`${L.maxTotalMbPerSubmission} MB`} />
            <Row k="Submissions / month" v={L.submissionsPerMonth} />
            <Row k="Video uploads" v={L.allowVideos ? "Yes" : "Via link"} />
            <Row k="Cloud links" v={L.cloudLinksAllowed ? `Up to ${L.maxCloudLinks}` : "No"} />
            <Row k="Review" v={L.priorityReview ? "Priority" : "Standard"} />
          </dl>
        </div>
        <div className="rounded-xl border border-line bg-surface/60 p-5 text-sm text-muted">
          Every submission is screened and reviewed by Potomac24 editors before publication. We may edit for length, style and accuracy.
        </div>
      </aside>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{k}</dt>
      <dd className="font-medium tabular-nums">{v}</dd>
    </div>
  );
}
