import "server-only";
import { cookies, headers } from "next/headers";
import { getDb } from "./db";
import { randomToken, sha256 } from "./crypto";

export const SESSION_COOKIE = "gs_session";
const SESSION_DAYS = 30;

export type User = {
  id: number;
  username: string;
  display_name: string;
  is_admin: number;
  is_public: number;
  /** 프로필 사진을 올린 시각 (없으면 null). 사진 주소의 캐시 무효화용 */
  avatar_updated_at: number | null;
};

async function isHttps(): Promise<boolean> {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  const h = await headers();
  return h.get("x-forwarded-proto") === "https";
}

export async function createSession(userId: number) {
  const token = randomToken();
  const expires = Date.now() + SESSION_DAYS * 86400_000;
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO sessions(token_hash, user_id, expires_at) VALUES(?, ?, ?)").run(sha256(token), userId, expires);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isHttps(),
    path: "/",
    expires: new Date(expires),
  });
}

export async function destroySession() {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (token) getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  c.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.is_admin, u.is_public, u.avatar_updated_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(sha256(token), Date.now()) as User | undefined;
  return row ? { ...row } : null;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "로그인이 필요합니다.");
  return user;
}
