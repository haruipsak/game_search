import { after, NextResponse } from "next/server";
import { getDb, tx } from "@/lib/db";
import { findGroupByCode, maxUsers } from "@/lib/groups";
import { clientIp, createLimiter, ipLimitKey } from "@/lib/limits";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { createSession, destroySession, HttpError, requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { prepareReset, resetPassword } from "@/lib/email";
import { withdraw } from "@/lib/withdraw";

type Body = {
  action: "login" | "register" | "logout" | "withdraw" | "requestReset" | "resetPassword";
  username?: string;
  password?: string;
  displayName?: string;
  inviteCode?: string;
  email?: string;
  code?: string;
};

// 대량 가입 방지. 학교·통신사처럼 여러 사람이 IP 하나를 같이 쓰기도 해서 넉넉히 둔다
const signups = createLimiter(10, 86400_000);
// 초대코드를 마구 넣어보는 것 방지
const wrongCodes = createLimiter(10, 15 * 60_000);

// 간단한 로그인 시도 제한 (IP+아이디 기준, 메모리)
const attempts = new Map<string, { n: number; until: number }>();

function clearAttempts(username: string) {
  const suffix = `|${username.toLowerCase()}`;
  for (const key of attempts.keys()) if (key.endsWith(suffix)) attempts.delete(key);
}

export const POST = handle(async (req: Request) => {
  const body = await readJson<Body>(req);
  const db = getDb();

  if (body.action === "logout") {
    await destroySession();
    return NextResponse.json({ ok: true });
  }

  if (body.action === "withdraw") {
    const user = await requireUser();
    withdraw(user, String(body.password ?? ""));
    // 로그인 실패 기록(접속 IP + 아이디)도 지운다
    clearAttempts(user.username);
    await destroySession();
    return NextResponse.json({ ok: true });
  }

  if (body.action === "requestReset") {
    const send = prepareReset(body.email);
    if (send) after(send);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "resetPassword") {
    const username = resetPassword(body.email, body.code, body.password);
    clearAttempts(username); // 비밀번호를 여러 번 틀려 막혀 있었어도 바로 로그인할 수 있게
    return NextResponse.json({ username });
  }

  const username = (body.username ?? "").trim();
  const password = body.password ?? "";
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) throw new HttpError(400, "아이디는 영문/숫자/_ 3~20자입니다.");
  if (password.length < 8) throw new HttpError(400, "비밀번호는 8자 이상이어야 합니다.");

  if (body.action === "register") {
    const ipKey = ipLimitKey(req);
    if (wrongCodes.blocked(ipKey)) throw new HttpError(429, "초대코드를 너무 많이 틀렸어요. 15분 후 다시 시도하세요.");
    if (signups.blocked(ipKey)) throw new HttpError(429, "지금 접속한 인터넷에서 오늘 가입할 수 있는 수를 넘었어요. 내일 다시 시도하거나 다른 인터넷으로 접속해 주세요.");
    const userCount = (db.prepare("SELECT COUNT(*) AS c FROM users").get() as { c: number }).c;
    if (userCount >= maxUsers()) throw new HttpError(403, "가입 인원이 가득 찼습니다. 관리자에게 문의하세요.");
    // 첫 가입자는 관리자가 되며 초대코드 없이 가입 가능. 그 외에는 그룹 초대코드가 있어야 가입되고 그 그룹에 들어간다
    const group = userCount > 0 ? findGroupByCode(body.inviteCode ?? "") : undefined;
    if (userCount > 0 && !group) {
      wrongCodes.hit(ipKey);
      throw new HttpError(403, "초대코드가 올바르지 않습니다.");
    }
    if (db.prepare("SELECT 1 FROM users WHERE username = ?").get(username)) throw new HttpError(409, "이미 사용 중인 아이디입니다.");
    const displayName = (body.displayName ?? "").trim().slice(0, 30) || username;
    const userId = tx(() => {
      const r = db
        .prepare("INSERT INTO users(username, display_name, password_hash, is_admin, created_at) VALUES(?, ?, ?, ?, ?)")
        .run(username, displayName, hashPassword(password), userCount === 0 ? 1 : 0, Date.now());
      const id = Number(r.lastInsertRowid);
      if (group) {
        db.prepare("INSERT INTO group_members(group_id, user_id, joined_at) VALUES(?, ?, ?)").run(group.id, id, Date.now());
      }
      return id;
    });
    signups.hit(ipKey);
    await createSession(userId);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "login") {
    const key = `${clientIp(req)}|${username.toLowerCase()}`;
    const a = attempts.get(key);
    if (a && a.n >= 5 && a.until > Date.now()) throw new HttpError(429, "로그인 시도가 너무 많습니다. 10분 후 다시 시도하세요.");
    const user = db.prepare("SELECT id, password_hash FROM users WHERE username = ?").get(username) as
      | { id: number; password_hash: string }
      | undefined;
    if (!user || !verifyPassword(password, user.password_hash)) {
      const n = a && a.until > Date.now() ? a.n + 1 : 1;
      attempts.set(key, { n, until: Date.now() + 10 * 60_000 });
      throw new HttpError(401, "아이디 또는 비밀번호가 올바르지 않습니다.");
    }
    attempts.delete(key);
    await createSession(user.id);
    return NextResponse.json({ ok: true });
  }

  throw new HttpError(400, "알 수 없는 요청입니다.");
});
