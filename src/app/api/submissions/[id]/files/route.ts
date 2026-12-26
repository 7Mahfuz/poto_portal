import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { handle, guestTokenFrom } from "@/lib/api";
import { fileRequestSchema, requestUpload } from "@/lib/submissions";

/** Checks limits and returns direct-upload instructions (R2, Cloudinary or local). */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const db = await getDb();
  const user = await getCurrentUser();
  const body = fileRequestSchema.parse(await req.json());
  const { file, ticket } = await requestUpload(db, id, user, guestTokenFrom(req), body);
  return NextResponse.json({ fileId: file.id, kind: file.kind, provider: file.provider, ticket });
});
