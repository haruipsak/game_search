import "server-only";
import { getDb, plain } from "./db";
import { HttpError } from "./auth";
import { FEEDBACK_KINDS, MAX_FEEDBACK_LENGTH, type FeedbackKind } from "./feedbackKinds";

/** 한 사람이 24시간 동안 보낼 수 있는 의견 수 (도배 방지) */
const MAX_PER_DAY = 10;

export type Feedback = { id: number; kind: FeedbackKind; message: string; created_at: number; done: number };
export type AdminFeedback = Feedback & { user_id: number; display_name: string; username: string; avatar_updated_at: number | null };

/** 저장한 의견(종류, 다듬은 내용)을 돌려준다 */
export function sendFeedback(userId: number, kind: unknown, rawMessage: unknown): { kind: FeedbackKind; message: string } {
  if (typeof kind !== "string" || !Object.hasOwn(FEEDBACK_KINDS, kind)) throw new HttpError(400, "의견 종류를 골라주세요.");
  const message = typeof rawMessage === "string" ? rawMessage.trim() : "";
  if (!message) throw new HttpError(400, "내용을 입력해 주세요.");
  if (message.length > MAX_FEEDBACK_LENGTH) throw new HttpError(400, `내용은 ${MAX_FEEDBACK_LENGTH}자까지 쓸 수 있어요.`);
  const db = getDb();
  const { c } = db
    .prepare("SELECT COUNT(*) AS c FROM feedback WHERE user_id = ? AND created_at > ?")
    .get(userId, Date.now() - 86400_000) as { c: number };
  if (c >= MAX_PER_DAY) throw new HttpError(429, `의견은 하루에 ${MAX_PER_DAY}개까지 보낼 수 있어요. 내일 다시 보내주세요.`);
  db.prepare("INSERT INTO feedback(user_id, kind, message, created_at) VALUES(?, ?, ?, ?)").run(userId, kind, message, Date.now());
  return { kind: kind as FeedbackKind, message };
}

export function getMyFeedback(userId: number): Feedback[] {
  return getDb()
    .prepare("SELECT id, kind, message, created_at, done FROM feedback WHERE user_id = ? ORDER BY id DESC LIMIT 50")
    .all(userId)
    .map(plain) as Feedback[];
}

/** 관리자용: 확인하지 않은 의견부터, 최근 순 */
export function getAllFeedback(): AdminFeedback[] {
  return getDb()
    .prepare(
      `SELECT f.id, f.kind, f.message, f.created_at, f.done, f.user_id, u.display_name, u.username, u.avatar_updated_at
       FROM feedback f JOIN users u ON u.id = f.user_id ORDER BY f.done, f.id DESC LIMIT 200`,
    )
    .all()
    .map(plain) as AdminFeedback[];
}

export function countNewFeedback(): number {
  return (getDb().prepare("SELECT COUNT(*) AS c FROM feedback WHERE done = 0").get() as { c: number }).c;
}

export function setFeedbackDone(id: number, done: boolean) {
  const r = getDb().prepare("UPDATE feedback SET done = ? WHERE id = ?").run(done ? 1 : 0, id);
  if (!r.changes) throw new HttpError(404, "없는 의견이에요.");
}

export function deleteFeedback(id: number) {
  const r = getDb().prepare("DELETE FROM feedback WHERE id = ?").run(id);
  if (!r.changes) throw new HttpError(404, "없는 의견이에요.");
}
