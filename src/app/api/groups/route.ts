import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { createGroup, joinGroup, leaveGroup, regenerateCode } from "@/lib/groups";

/**
 * body.action:
 *  - create     : 그룹 만들기 { name }
 *  - join       : 초대코드로 참여 { code }
 *  - leave      : 그룹 나가기 { groupId }
 *  - regenerate : 초대코드 재발급 (만든 사람만) { groupId }
 */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson<{ action?: string; name?: string; code?: string; groupId?: number }>(req);
  const groupId = Number(body.groupId);

  switch (body.action) {
    case "create":
      return NextResponse.json(createGroup(user.id, String(body.name ?? "")));
    case "join":
      return NextResponse.json(joinGroup(user.id, String(body.code ?? "")));
    case "leave":
      leaveGroup(user.id, groupId);
      return NextResponse.json({ ok: true });
    case "regenerate":
      regenerateCode(user.id, groupId);
      return NextResponse.json({ ok: true });
    default:
      throw new HttpError(400, "알 수 없는 요청입니다.");
  }
});
