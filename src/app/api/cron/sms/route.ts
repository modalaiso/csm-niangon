import { timingSafeEqual, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { processSmsQueue } from "@/lib/sms/worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || !authorization?.startsWith("Bearer ")) return false;

  const supplied = createHash("sha256")
    .update(authorization.slice(7))
    .digest();
  const expected = createHash("sha256").update(secret).digest();
  return timingSafeEqual(supplied, expected);
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const result = await processSmsQueue();
    return NextResponse.json(result);
  } catch (error) {
    console.error("Erreur du traitement de la file SMS:", error);
    return NextResponse.json(
      { error: "sms_queue_failed" },
      { status: 500 },
    );
  }
}
