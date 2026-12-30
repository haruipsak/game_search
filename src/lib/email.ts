import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";
import { HttpError, type User } from "./auth";
import { hashPassword, hmac, verifyPassword } from "./crypto";
import { mailReady, sendMail } from "./mail";

type Purpose = "verify" | "reset";

const CODE_MINUTES = 15;
/** 코드 하나를 틀릴 수 있는 횟수. 넘으면 새 코드를 받아야 한다 */
const MAX_ATTEMPTS = 5;
const RESEND_MS = 60_000;
/** 한 계정이 정해진 시간 안에 받을 수 있는 메일 수 (남의 메일함에 도배하거나 코드를 계속 찍어보는 것 방지) */
const LIMITS: Record<Purpose, { count: number; windowMs: number }> = {
  verify: { count: 5, windowMs: 86400_000 },
  reset: { count: 5, windowMs: 3600_000 },
};
const WRONG_CODE = "인증번호가 틀렸거나 만료됐어요.";

function normalizeEmail(raw: unknown): string {
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[a-z0-9._%+-]+@([a-z0-9-]+\.)+[a-z]{2,}$/.test(email)) {
    throw new HttpError(400, "이메일 주소를 다시 확인해 주세요.");
  }
  return email;
}

function assertMailReady() {
  if (!mailReady()) throw new HttpError(503, "아직 메일 발송이 준비되지 않았어요.");
}

/** 6자리라 해시만 저장하면 DB 가 유출됐을 때 바로 풀리므로 APP_SECRET 을 섞는다 */
const codeHash = (userId: number, purpose: Purpose, code: string) => hmac(`email-code|${purpose}|${userId}|${code}`);

type CodeRow = {
  email: string;
  code_hash: string;
  expires_at: number;
  attempts: number;
  window_start: number;
  sent_count: number;
  last_sent_at: number;
};

function getCode(userId: number, purpose: Purpose) {
  return getDb().prepare("SELECT * FROM email_codes WHERE user_id = ? AND purpose = ?").get(userId, purpose) as CodeRow | undefined;
}

/** 새 인증번호를 만든다 (이전 번호는 못 쓰게 됨) */
function issueCode(userId: number, purpose: Purpose, email: string): string {
  const now = Date.now();
  const { count, windowMs } = LIMITS[purpose];
  const old = getCode(userId, purpose);
  const sameWindow = !!old && now - old.window_start < windowMs;
  if (old && now - old.last_sent_at < RESEND_MS) throw new HttpError(429, "메일은 1분에 한 번만 보낼 수 있어요. 잠시 후 다시 시도해 주세요.");
  if (sameWindow && old.sent_count >= count) throw new HttpError(429, "메일을 너무 많이 요청했어요. 나중에 다시 시도해 주세요.");
  const code = String(crypto.randomInt(1_000_000)).padStart(6, "0");
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO email_codes(user_id, purpose, email, code_hash, expires_at, attempts, window_start, sent_count, last_sent_at)
       VALUES(?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    )
    .run(
      userId,
      purpose,
      email,
      codeHash(userId, purpose, code),
      now + CODE_MINUTES * 60_000,
      sameWindow ? old.window_start : now,
      sameWindow ? old.sent_count + 1 : 1,
      now,
    );
  return code;
}

/** 번호가 맞으면 그 번호를 보낸 이메일 주소를 돌려주고 번호는 다시 못 쓰게 한다. 틀리면 null */
function consumeCode(userId: number, purpose: Purpose, rawCode: unknown): string | null {
  const row = getCode(userId, purpose);
  if (!row || !row.code_hash || row.expires_at < Date.now() || row.attempts >= MAX_ATTEMPTS) return null;
  const expected = Buffer.from(row.code_hash);
  const actual = Buffer.from(codeHash(userId, purpose, String(rawCode ?? "").trim()));
  const db = getDb();
  if (!crypto.timingSafeEqual(expected, actual)) {
    db.prepare("UPDATE email_codes SET attempts = attempts + 1 WHERE user_id = ? AND purpose = ?").run(userId, purpose);
    return null;
  }
  // 발송 횟수 제한은 이어져야 하므로 행은 남기고 번호와 주소만 비운다
  db.prepare("UPDATE email_codes SET code_hash = '', email = '' WHERE user_id = ? AND purpose = ?").run(userId, purpose);
  return row.email;
}

export function getEmail(userId: number): string | null {
  return (getDb().prepare("SELECT email FROM users WHERE id = ?").get(userId) as { email: string | null } | undefined)?.email ?? null;
}

/** 이메일은 비밀번호를 바꿀 수 있는 열쇠라서, 등록·변경·삭제할 때 비밀번호를 다시 확인한다 */
function assertPassword(userId: number, password: unknown) {
  const row = getDb().prepare("SELECT password_hash FROM users WHERE id = ?").get(userId) as { password_hash: string };
  if (!verifyPassword(String(password ?? ""), row.password_hash)) throw new HttpError(400, "비밀번호가 틀렸습니다.");
}

/** 이메일 등록·변경 1단계: 그 주소로 인증번호를 보낸다. 인증하기 전에는 등록되지 않는다 */
export async function sendVerifyCode(user: User, rawEmail: unknown, password: unknown) {
  assertMailReady();
  const email = normalizeEmail(rawEmail);
  assertPassword(user.id, password);
  if (email === getEmail(user.id)) throw new HttpError(400, "이미 등록한 이메일이에요.");
  const code = issueCode(user.id, "verify", email);
  try {
    await sendMail(
      email,
      "[같겜] 이메일 인증번호",
      `${user.display_name} 님, 같겜 이메일 등록 인증번호예요.\n\n${code}\n\n${CODE_MINUTES}분 안에 입력해 주세요. 직접 요청하지 않았다면 이 메일은 무시하세요.`,
    );
  } catch (e) {
    console.error("인증 메일 발송 실패:", (e as Error).message);
    getDb().prepare("UPDATE email_codes SET last_sent_at = 0 WHERE user_id = ? AND purpose = 'verify'").run(user.id);
    throw new HttpError(502, "메일을 보내지 못했어요. 주소를 확인하고 다시 시도해 주세요.");
  }
}

/** 이메일 등록·변경 2단계 */
export function verifyEmail(userId: number, code: unknown): string {
  const email = consumeCode(userId, "verify", code);
  if (!email) throw new HttpError(400, WRONG_CODE);
  const db = getDb();
  if (db.prepare("SELECT 1 FROM users WHERE email = ? AND id <> ?").get(email, userId)) {
    throw new HttpError(409, "이미 다른 계정에 등록된 이메일이에요.");
  }
  db.prepare("UPDATE users SET email = ? WHERE id = ?").run(email, userId);
  // 예전 주소로 보낸 비밀번호 찾기 번호는 못 쓰게 한다
  db.prepare("UPDATE email_codes SET code_hash = '', email = '' WHERE user_id = ? AND purpose = 'reset'").run(userId);
  return email;
}

export function removeEmail(userId: number, password: unknown) {
  assertPassword(userId, password);
  const db = getDb();
  db.prepare("UPDATE users SET email = NULL WHERE id = ?").run(userId);
  db.prepare("DELETE FROM email_codes WHERE user_id = ? AND purpose = 'reset'").run(userId);
}

/**
 * 비밀번호 찾기 1단계. 등록된 이메일인지 화면으로 알 수 없도록 결과를 알려주지 않는다.
 * 보낼 메일이 있으면 발송 함수를 돌려주고, 응답 시간으로도 구분되지 않게 호출하는 쪽에서 응답 뒤에 실행한다
 */
export function prepareReset(rawEmail: unknown): (() => Promise<void>) | null {
  assertMailReady();
  const email = normalizeEmail(rawEmail);
  const user = getDb().prepare("SELECT id, username FROM users WHERE email = ?").get(email) as { id: number; username: string } | undefined;
  if (!user) return null;
  let code: string;
  try {
    code = issueCode(user.id, "reset", email);
  } catch (e) {
    if (e instanceof HttpError) return null; // 횟수 제한에 걸린 것도 알려주지 않는다
    throw e;
  }
  return async () => {
    try {
      await sendMail(
        email,
        "[같겜] 비밀번호 찾기 인증번호",
        `같겜 비밀번호를 새로 정하기 위한 인증번호예요.\n\n아이디: ${user.username}\n인증번호: ${code}\n\n${CODE_MINUTES}분 안에 입력해 주세요. 직접 요청하지 않았다면 이 메일은 무시하세요. 비밀번호는 바뀌지 않아요.`,
      );
    } catch (e) {
      console.error("비밀번호 찾기 메일 발송 실패:", (e as Error).message);
      getDb().prepare("UPDATE email_codes SET last_sent_at = 0 WHERE user_id = ? AND purpose = 'reset'").run(user.id);
    }
  };
}

/** 비밀번호 찾기 2단계. 바꾸면 모든 기기에서 로그아웃된다. 바꾼 계정의 아이디를 돌려준다 */
export function resetPassword(rawEmail: unknown, code: unknown, newPassword: unknown): string {
  const email = normalizeEmail(rawEmail);
  if (typeof newPassword !== "string" || newPassword.length < 8) throw new HttpError(400, "비밀번호는 8자 이상이어야 합니다.");
  const db = getDb();
  const user = db.prepare("SELECT id, username FROM users WHERE email = ?").get(email) as { id: number; username: string } | undefined;
  if (!user || consumeCode(user.id, "reset", code) !== email) throw new HttpError(400, WRONG_CODE);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(newPassword), user.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
  return user.username;
}
