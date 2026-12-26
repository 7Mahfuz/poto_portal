import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { handle, guestTokenFrom } from "@/lib/api";
import { submitForReview } from "@/lib/submissions";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const db = await getDb();
  const user = await getCurrentUser();
  const s = await submitForReview(db, id, user, guestTokenFrom(req));
  return NextResponse.json({ id: s.id, code: s.code, status: s.status });
});
