import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { handle, guestTokenFrom } from "@/lib/api";
import { withdraw } from "@/lib/submissions";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  await withdraw(await getDb(), id, await getCurrentUser(), guestTokenFrom(req));
  return NextResponse.json({ ok: true });
});
