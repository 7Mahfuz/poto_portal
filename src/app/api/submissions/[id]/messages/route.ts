import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { handle, guestTokenFrom } from "@/lib/api";
import { addSubmitterMessage } from "@/lib/submissions";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { body } = z.object({ body: z.string() }).parse(await req.json());
  await addSubmitterMessage(await getDb(), id, await getCurrentUser(), guestTokenFrom(req), body);
  return NextResponse.json({ ok: true });
});
