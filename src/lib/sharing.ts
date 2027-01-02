import "server-only";
import { getDb } from "./db";
import { HttpError } from "./auth";

/**
 * 그룹 사람들에게 보여줄 게임 고르기.
 * 게임마다 직접 고른 것(game_sharing)이 먼저고, 없으면 성인 게임과 Steam 에서 지워져 성인용인지 알 수 없는 게임은 users.show_adult 를 켠 사람 것만 보인다.
 * 숨긴 게임은 그룹 화면에서 본인에게도 나오지 않는다 (지금 남에게 무엇이 보이는지 그대로 알 수 있게).
 */

/** 이 사람의 이 게임이 숨겨져 있으면 1, 아니면 0 인 SQL. 인자는 사용자 ID 와 title_norm 컬럼 */
export function hiddenSql(userId: string, titleNorm: string): string {
  return `COALESCE(
    (SELECT gs.hidden FROM game_sharing gs WHERE gs.user_id = ${userId} AND gs.title_norm = ${titleNorm}),
    (SELECT COALESCE(gn.adult, 0) > 0 AND su.show_adult = 0 FROM game_names gn JOIN users su ON su.id = ${userId} WHERE gn.title_norm = ${titleNorm}), 0)`;
}

/** 남에게 게임을 보여주는 모든 조회에 붙이는 조건 */
export const sharedSql = (userId: string, titleNorm: string) => `${hiddenSql(userId, titleNorm)} = 0`;

/** 순위를 매길 사람들의 user id 를 고르는 SQL 과 인자. groupId 가 null 이면 전체 순위에 참여한 사람들 */
export function rankedUsers(groupId: number | null): { sql: string; args: number[] } {
  return groupId === null
    ? { sql: "SELECT id FROM users WHERE is_public = 1 AND site_ranking = 1", args: [] }
    : { sql: "SELECT u.id FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND u.is_public = 1", args: [groupId] };
}

export function setGameHidden(userId: number, titleNorm: string, hidden: boolean) {
  const db = getDb();
  if (!db.prepare("SELECT 1 FROM games WHERE user_id = ? AND title_norm = ? LIMIT 1").get(userId, titleNorm)) {
    throw new HttpError(404, "내 서재에 없는 게임이에요.");
  }
  // 직접 숨긴 것은 나중에 성인 게임 공개를 켜도 계속 숨긴다. 보이기는 기본이 숨김인 게임에만 적어 둔다
  db.prepare("DELETE FROM game_sharing WHERE user_id = ? AND title_norm = ?").run(userId, titleNorm);
  const byDefault = (db.prepare(`SELECT ${hiddenSql("u.id", "?")} AS h FROM users u WHERE u.id = ?`).get(titleNorm, titleNorm, userId) as { h: number }).h;
  if (hidden || byDefault) db.prepare("INSERT INTO game_sharing(user_id, title_norm, hidden) VALUES(?, ?, ?)").run(userId, titleNorm, Number(hidden));
}

/** 설정 화면용 */
export function getSharing(userId: number): { showAdult: boolean; adultCount: number; unknownCount: number; siteRanking: boolean } {
  const db = getDb();
  const { show_adult, site_ranking } = db.prepare("SELECT show_adult, site_ranking FROM users WHERE id = ?").get(userId) as {
    show_adult: number;
    site_ranking: number;
  };
  const count = (adult: number) =>
    (
      db
        .prepare("SELECT COUNT(DISTINCT g.title_norm) AS c FROM games g JOIN game_names n ON n.title_norm = g.title_norm WHERE g.user_id = ? AND n.adult = ?")
        .get(userId, adult) as { c: number }
    ).c;
  return { showAdult: !!show_adult, adultCount: count(1), unknownCount: count(2), siteRanking: !!site_ranking };
}
