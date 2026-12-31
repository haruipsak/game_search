import { after, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { sendFeedback } from "@/lib/feedback";
import { notifyFeedback } from "@/lib/discord";

/** 개발자에게 의견 보내기 { kind, message } */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson(req);
  const saved = sendFeedback(user.id, body.kind, body.message);
  // 응답을 먼저 보내서, Discord 가 느리거나 실패해도 의견 보내기는 영향을 받지 않는다
  after(() => notifyFeedback({ ...saved, displayName: user.display_name, username: user.username }));
  return NextResponse.json({ ok: true });
});
