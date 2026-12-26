import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { localPath, verifyLocalToken } from "@/lib/storage";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/mp4",
  pdf: "application/pdf", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", txt: "text/plain", rtf: "application/rtf",
};

export async function GET(req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const k = key.map(decodeURIComponent).join("/");
  const u = new URL(req.url);
  if (!verifyLocalToken("get", k, Number(u.searchParams.get("exp")), 0, u.searchParams.get("t") ?? ""))
    return NextResponse.json({ error: "Link expired" }, { status: 403 });
  const p = localPath(k);
  if (!fs.existsSync(p)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const ext = path.extname(p).slice(1).toLowerCase();
  const stat = fs.statSync(p);
  const headers: Record<string, string> = {
    "Content-Type": TYPES[ext] ?? "application/octet-stream",
    "Content-Length": String(stat.size),
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };
  if (u.searchParams.get("dl") || !["jpg", "jpeg", "png", "webp", "gif", "mp4", "webm", "mov", "m4v", "pdf"].includes(ext)) {
    headers["Content-Disposition"] = `attachment; filename="${path.basename(p).replace(/^[0-9a-f-]{36}-/, "")}"`;
  }
  return new Response(Readable.toWeb(fs.createReadStream(p)) as ReadableStream, { headers });
}
