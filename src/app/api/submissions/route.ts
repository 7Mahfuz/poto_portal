import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getCurrentUser, clientIp } from "@/lib/auth";
import { handle, guestTokenFrom } from "@/lib/api";
import { draftSchema, saveDraft, PortalError } from "@/lib/submissions";
import { verifyTurnstile } from "@/lib/turnstile";
import { ipHash } from "@/lib/tokens";

/** Create or update a draft (content + cloud links). Files are uploaded separately. */
export const POST = handle(async (req: Request) => {
  const db = await getDb();
  const user = await getCurrentUser();
  const input = draftSchema.parse(await req.json());
  const ip = await clientIp();
  if (!user && !input.id && !(await verifyTurnstile(input.turnstileToken, ip))) {
    throw new PortalError("Please complete the verification check.", 400);
  }
  const { submission, guestToken, ctx } = await saveDraft(db, input, user, { ipHash: ipHash(ip), guestToken: guestTokenFrom(req) });
  return NextResponse.json({ id: submission.id, code: submission.code, guestToken, limits: ctx.limits });
});
