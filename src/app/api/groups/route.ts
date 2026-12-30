import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { createLimiter } from "@/lib/limits";
import {
  createGroup,
  joinGroup,
  kickMember,
  leaveGroup,
  regenerateCode,
  renameGroup,
  setGroupDiscord,
  setManager,
  unbanMember,
} from "@/lib/groups";

// 로그인한 사람이 초대코드를 마구 넣어보는 것 방지 (계정별)
const wrongCodes = createLimiter(10, 15 * 60_000);

/**
 * body.action:
 *  - create     : 그룹 만들기 { name }
 *  - join       : 초대코드로 참여 { code }
 *  - leave      : 그룹 나가기 { groupId }
 *  - regenerate : 초대코드 재발급 (만든 사람만) { groupId }
 *  - rename     : 그룹 이름 변경 (만든 사람 또는 관리자) { groupId, name }
 *  - discord    : Discord 서버 초대 링크 등록/삭제 (만든 사람 또는 관리자) { groupId, invite }
 *  - manager    : 그룹원에게 관리자 권한 주기/빼기 (만든 사람만) { groupId, userId, allow }
 *  - kick       : 그룹원 내보내기 (만든 사람 또는 관리자) { groupId, userId }
 *  - unban      : 내보낸 사람 차단 해제 (만든 사람만) { groupId, userId }
 */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson<{
    action?: string;
    name?: string;
    code?: string;
    groupId?: number;
    invite?: string;
    userId?: number;
    allow?: boolean;
  }>(req);
  const groupId = Number(body.groupId);
  const targetId = Number(body.userId);

  switch (body.action) {
    case "create":
      return NextResponse.json(createGroup(user.id, String(body.name ?? "")));
    case "join": {
      const key = String(user.id);
      if (wrongCodes.blocked(key)) throw new HttpError(429, "초대코드를 너무 많이 틀렸어요. 15분 후 다시 시도하세요.");
      try {
        return NextResponse.json(joinGroup(user.id, String(body.code ?? "")));
      } catch (e) {
        if (e instanceof HttpError && e.status === 404) wrongCodes.hit(key); // 404 = 없는 초대코드
        throw e;
      }
    }
    case "leave":
      leaveGroup(user.id, groupId);
      return NextResponse.json({ ok: true });
    case "regenerate":
      regenerateCode(user.id, groupId);
      return NextResponse.json({ ok: true });
    case "rename":
      renameGroup(user.id, groupId, String(body.name ?? ""));
      return NextResponse.json({ ok: true });
    case "discord":
      setGroupDiscord(user.id, groupId, String(body.invite ?? ""));
      return NextResponse.json({ ok: true });
    case "manager":
      setManager(user.id, groupId, targetId, body.allow === true);
      return NextResponse.json({ ok: true });
    case "kick":
      kickMember(user.id, groupId, targetId);
      return NextResponse.json({ ok: true });
    case "unban":
      unbanMember(user.id, groupId, targetId);
      return NextResponse.json({ ok: true });
    default:
      throw new HttpError(400, "알 수 없는 요청입니다.");
  }
});
