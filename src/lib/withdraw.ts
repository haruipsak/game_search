import "server-only";
import { getDb, tx } from "./db";
import { HttpError, type User } from "./auth";
import { verifyPassword } from "./crypto";

/**
 * 사용자와 관련 정보를 모두 지운다 (되돌릴 수 없음). tx 안에서 호출할 것.
 * 연결 계정·토큰·게임·세션·프로필·그룹 멤버십·차단 기록은 users 를 지울 때 ON DELETE CASCADE 로 같이 지워진다.
 * 이 사람이 만든 그룹은 가장 먼저 들어온 다른 멤버에게 넘기고, 남는 멤버가 없으면 그룹을 지운다
 */
export function deleteUserData(userId: number) {
  const db = getDb();
  const owned = db.prepare("SELECT id FROM share_groups WHERE owner_id = ?").all(userId) as { id: number }[];
  for (const { id } of owned) {
    const next = db
      .prepare("SELECT user_id FROM group_members WHERE group_id = ? AND user_id <> ? ORDER BY joined_at LIMIT 1")
      .get(id, userId) as { user_id: number } | undefined;
    if (next) {
      db.prepare("UPDATE share_groups SET owner_id = ? WHERE id = ?").run(next.user_id, id);
      db.prepare("UPDATE group_members SET is_manager = 0 WHERE group_id = ? AND user_id = ?").run(id, next.user_id);
    } else {
      db.prepare("DELETE FROM share_groups WHERE id = ?").run(id);
    }
  }
  db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  // 이 사람만 남아 있던 그룹(만든 사람은 이미 나간 경우)은 빈 그룹이 되므로 정리
  db.prepare("DELETE FROM share_groups WHERE id NOT IN (SELECT DISTINCT group_id FROM group_members)").run();
}

/** 본인 가입 탈퇴. 비밀번호를 한 번 더 확인한다 */
export function withdraw(user: User, password: string) {
  // 관리자는 첫 가입자 한 명뿐이라, 탈퇴하면 사이트를 관리할 사람이 없어진다
  if (user.is_admin) throw new HttpError(400, "사이트 관리자는 탈퇴할 수 없어요.");
  const row = getDb().prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as { password_hash: string };
  if (!verifyPassword(password, row.password_hash)) throw new HttpError(400, "비밀번호가 틀렸습니다.");
  tx(() => deleteUserData(user.id));
}
