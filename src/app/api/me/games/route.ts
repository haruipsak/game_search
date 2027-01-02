import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { setGameHidden } from "@/lib/sharing";

/** 내 게임 하나를 그룹 사람들에게 숨기거나 보이기 { titleNorm, hidden } */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const { titleNorm, hidden } = await readJson(req);
  if (typeof titleNorm !== "string" || typeof hidden !== "boolean") throw new HttpError(400, "잘못된 요청입니다.");
  setGameHidden(user.id, titleNorm, hidden);
  return NextResponse.json({ ok: true });
});
