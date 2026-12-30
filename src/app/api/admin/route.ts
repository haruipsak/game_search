import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { adminDeleteGroup, adminDeleteUser, adminSetOwner } from "@/lib/admin";
import { deleteFeedback, setFeedbackDone } from "@/lib/feedback";

/**
 * 사이트 관리자 전용 정리 기능. body.action:
 *  - deleteUser  : 가입자 삭제 { userId }
 *  - deleteGroup : 그룹 삭제 { groupId }
 *  - setOwner    : 그룹을 만든 사람 바꾸기 { groupId, userId }
 *  - feedbackDone   : 의견 확인함/되돌리기 { feedbackId, done }
 *  - deleteFeedback : 의견 삭제 { feedbackId }
 */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  if (!user.is_admin) throw new HttpError(403, "사이트 관리자만 할 수 있어요.");
  const body = await readJson<{ action?: string; userId?: number; groupId?: number; feedbackId?: number; done?: boolean }>(req);
  const userId = Number(body.userId);
  const groupId = Number(body.groupId);

  switch (body.action) {
    case "deleteUser":
      adminDeleteUser(user.id, userId);
      break;
    case "deleteGroup":
      adminDeleteGroup(groupId);
      break;
    case "setOwner":
      adminSetOwner(groupId, userId);
      break;
    case "feedbackDone":
      setFeedbackDone(Number(body.feedbackId), !!body.done);
      break;
    case "deleteFeedback":
      deleteFeedback(Number(body.feedbackId));
      break;
    default:
      throw new HttpError(400, "알 수 없는 요청입니다.");
  }
  return NextResponse.json({ ok: true });
});
