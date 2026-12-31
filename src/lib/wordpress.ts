import { env, integrations } from "./env";
import type { Organization, Submission, SubmissionFile, SubmissionLink } from "@/db/schema";
import { fileUrl } from "./storage";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function buildPostHtml(s: Submission, files: SubmissionFile[], links: SubmissionLink[], org: Organization | null) {
  const parts: string[] = [];
  if (s.subtitle) parts.push(`<p><em>${esc(s.subtitle)}</em></p>`);
  for (const para of s.body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
    parts.push(`<p>${esc(para).replace(/\n/g, "<br />")}</p>`);
  }
  for (const f of files.filter((f) => f.status === "uploaded")) {
    const url = await fileUrl(f, { forPublishing: true });
    if (f.kind === "image") parts.push(`<figure><img src="${esc(url)}" alt="${esc(f.caption ?? s.title)}" />${f.caption ? `<figcaption>${esc(f.caption)}</figcaption>` : ""}</figure>`);
    else if (f.kind === "video") parts.push(`<figure><video controls src="${esc(url)}"></video></figure>`);
  }
  const source = org?.name ?? s.contactOrganization;
  if (source) parts.push(`<p><strong>Source:</strong> ${esc(source)}</p>`);
  void links; // cloud links stay in the portal for editors; they are not public.
  return parts.join("\n\n");
}

export type WpResult = { id: number; editUrl: string; simulated: boolean };

/** Creates the WordPress post (draft by default). Simulated when WP credentials are not configured. */
export async function pushToWordPress(s: Submission, files: SubmissionFile[], links: SubmissionLink[], org: Organization | null): Promise<WpResult> {
  if (!integrations.wordpress()) {
    return { id: Math.floor(10000 + Math.random() * 89999), editUrl: "", simulated: true };
  }
  // Built only for real posts: this step copies R2 media to the public bucket.
  const content = await buildPostHtml(s, files, links, org);
  const base = env.wordpress.url!.replace(/\/$/, "");
  const auth = Buffer.from(`${env.wordpress.user}:${env.wordpress.appPassword}`).toString("base64");
  const res = await fetch(`${base}/wp-json/wp/v2/posts`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ title: s.title, content, excerpt: s.summary, status: env.wordpress.postStatus }),
  });
  if (!res.ok) throw new Error(`WordPress returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const post = (await res.json()) as { id: number };
  return { id: post.id, editUrl: `${base}/wp-admin/post.php?post=${post.id}&action=edit`, simulated: false };
}
