import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { handle, guestTokenFrom } from "@/lib/api";
import { completeUpload } from "@/lib/submissions";
import { thumbUrl } from "@/lib/storage";

const schema = z.object({
  cloudinary: z
    .object({ public_id: z.string(), version: z.union([z.number(), z.string()]), signature: z.string(), bytes: z.number(), secure_url: z.string() })
    .optional(),
});

/** Called by the browser after a direct upload; the server verifies the object really exists. */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { cloudinary } = schema.parse(await req.json().catch(() => ({})));
  const f = await completeUpload(await getDb(), id, await getCurrentUser(), guestTokenFrom(req), cloudinary);
  return NextResponse.json({ id: f.id, kind: f.kind, filename: f.filename, sizeBytes: f.sizeBytes, provider: f.provider, previewUrl: await thumbUrl(f) });
});
