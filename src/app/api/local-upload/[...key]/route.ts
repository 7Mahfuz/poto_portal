import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { NextResponse } from "next/server";
import { localPath, verifyLocalToken } from "@/lib/storage";

/** Local-disk stand-in for R2/Cloudinary, used only when no storage keys are configured. */
export async function PUT(req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const k = key.map(decodeURIComponent).join("/");
  const u = new URL(req.url);
  const exp = Number(u.searchParams.get("exp"));
  const max = Number(u.searchParams.get("max"));
  if (!verifyLocalToken("put", k, exp, max, u.searchParams.get("t") ?? "")) return NextResponse.json({ error: "Upload link expired or invalid." }, { status: 403 });
  if (!req.body) return NextResponse.json({ error: "Empty upload" }, { status: 400 });
  const dest = localPath(k);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let size = 0;
  const reader = Readable.fromWeb(req.body as import("node:stream/web").ReadableStream);
  reader.on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > max) reader.destroy(new Error("too_large"));
  });
  try {
    await pipeline(reader, fs.createWriteStream(dest));
  } catch {
    fs.rmSync(dest, { force: true });
    return NextResponse.json({ error: "File is larger than allowed." }, { status: 413 });
  }
  return NextResponse.json({ ok: true, size });
}
