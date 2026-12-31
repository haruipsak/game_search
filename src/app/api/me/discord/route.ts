import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { createLinkCode, setPlayHidden, setTracking, unlinkDiscord } from "@/lib/discordPlay";

/**
 * Discord 접속 시간 기록. body.action:
 *  - code   : 연결 코드 받기 → { code }
 *  - toggle : 기록 켜고 끄기 { enabled }
 *  - hide   : 게임 하나를 기록에서 빼거나 다시 넣기 { titleNorm, hidden }
 *  - unlink : 연결 끊기 (기록도 삭제)
 */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson(req);
  switch (body.action) {
    case "code":
      return NextResponse.json({ code: createLinkCode(user.id) });
    case "toggle":
      setTracking(user.id, body.enabled === true);
      break;
    case "hide":
      setPlayHidden(user.id, String(body.titleNorm ?? ""), body.hidden === true);
      break;
    case "unlink":
      unlinkDiscord(user.id);
      break;
    default:
      throw new HttpError(400, "알 수 없는 요청입니다.");
  }
  return NextResponse.json({ ok: true });
});
