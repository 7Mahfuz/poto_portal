"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Send } from "lucide-react";

const hdrs = (tok?: string): HeadersInit => ({ "Content-Type": "application/json", ...(tok ? { "x-guest-token": tok } : {}) });

export function MessageBox({ submissionId, guestToken }: { submissionId: string; guestToken?: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="mt-4 space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const res = await fetch(`/api/submissions/${submissionId}/messages`, { method: "POST", headers: hdrs(guestToken), body: JSON.stringify({ body }) });
        setBusy(false);
        if (!res.ok) return setErr((await res.json().catch(() => ({}))).error ?? "Could not send.");
        setBody("");
        router.refresh();
      }}
    >
      <label className="label" htmlFor="msg">Message the editors</label>
      <textarea id="msg" className="input min-h-20" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} required />
      {err && <p className="text-sm text-rose-700">{err}</p>}
      <button className="btn-secondary btn-sm" disabled={busy || !body.trim()}>
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Send
      </button>
    </form>
  );
}

export function WithdrawButton({ submissionId, guestToken }: { submissionId: string; guestToken?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn-danger btn-sm"
      data-tip="Take this back from the editors. It cannot be undone"
      disabled={busy}
      onClick={async () => {
        if (!confirm("Withdraw this submission? Editors will stop reviewing it. This cannot be undone.")) return;
        setBusy(true);
        const res = await fetch(`/api/submissions/${submissionId}/withdraw`, { method: "POST", headers: hdrs(guestToken) });
        setBusy(false);
        if (!res.ok) return alert((await res.json().catch(() => ({}))).error ?? "Could not withdraw.");
        router.refresh();
      }}
    >
      Withdraw
    </button>
  );
}

export function SubmitDraftButton({ submissionId, guestToken, label = "Submit for review" }: { submissionId: string; guestToken?: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn-primary btn-sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await fetch(`/api/submissions/${submissionId}/submit`, { method: "POST", headers: hdrs(guestToken) });
        setBusy(false);
        if (!res.ok) return alert((await res.json().catch(() => ({}))).error ?? "Could not submit.");
        router.refresh();
      }}
    >
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />} {label}
    </button>
  );
}

export function CopyButton({ text, label = "Copy link" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary btn-sm"
      data-tip="Copy to the clipboard"
      onClick={async () => {
        await navigator.clipboard.writeText(text.startsWith("/") ? window.location.origin + text : text);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}
