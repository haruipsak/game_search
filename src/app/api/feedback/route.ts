import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { sendFeedback } from "@/lib/feedback";

/** 개발자에게 의견 보내기 { kind, message } */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson(req);
  sendFeedback(user.id, body.kind, body.message);
  return NextResponse.json({ ok: true });
});
