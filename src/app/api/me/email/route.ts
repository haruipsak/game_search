import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { removeEmail, sendVerifyCode, verifyEmail } from "@/lib/email";

/**
 * 비밀번호 찾기에 쓸 이메일 관리. body.action:
 *  - send   : 인증번호 보내기 { email, password }
 *  - verify : 인증번호 확인하고 등록 { code }
 *  - remove : 등록한 이메일 지우기 { password }
 */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson(req);
  switch (body.action) {
    case "send":
      await sendVerifyCode(user, body.email, body.password);
      return NextResponse.json({ ok: true });
    case "verify":
      return NextResponse.json({ email: verifyEmail(user.id, body.code) });
    case "remove":
      removeEmail(user.id, body.password);
      return NextResponse.json({ ok: true });
    default:
      throw new HttpError(400, "알 수 없는 요청입니다.");
  }
});
