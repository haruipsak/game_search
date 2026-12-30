import "server-only";
import { getDb, newInviteCode, plain, tx } from "./db";
import { HttpError } from "./auth";

/** 한 사람이 만들거나 들어갈 수 있는 그룹 수 상한 (남용 방지) */
const MAX_GROUPS_PER_USER = 20;

/** 전체 가입자 수 상한. 환경변수 MAX_USERS 로 바꿀 수 있음 (기본 100) */
export function maxUsers(): number {
  const n = Number(process.env.MAX_USERS);
  return Number.isInteger(n) && n > 0 ? n : 100;
}

/**
 * "viewer 가 볼 수 있는 사람" 조건 SQL. 파라미터로 viewerId 를 두 번 넘긴다.
 * 본인이거나, 라이브러리를 공개했고 viewer 와 같은 그룹에 하나라도 속한 사람.
 */
export function visibleUserSql(alias: string): string {
  return `(${alias}.id = ? OR (${alias}.is_public = 1 AND ${alias}.id IN (
    SELECT gm2.user_id FROM group_members gm1
    JOIN group_members gm2 ON gm2.group_id = gm1.group_id
    WHERE gm1.user_id = ?)))`;
}

/** 같은 그룹에 하나라도 속해 있는지 (공개 여부와 무관) */
export function sharesGroup(a: number, b: number): boolean {
  if (a === b) return true;
  return !!getDb()
    .prepare(
      `SELECT 1 FROM group_members x JOIN group_members y ON y.group_id = x.group_id
       WHERE x.user_id = ? AND y.user_id = ? LIMIT 1`,
    )
    .get(a, b);
}

export type GroupMember = { id: number; display_name: string; is_public: number; game_count: number };
export type MyGroup = {
  id: number;
  name: string;
  invite_code: string;
  is_owner: boolean;
  members: GroupMember[];
};

/** 내가 속한 그룹들과 각 그룹의 멤버 */
export function getMyGroups(userId: number): MyGroup[] {
  const db = getDb();
  const groups = db
    .prepare(
      `SELECT g.id, g.name, g.invite_code, g.owner_id FROM share_groups g
       JOIN group_members m ON m.group_id = g.id
       WHERE m.user_id = ? ORDER BY m.joined_at`,
    )
    .all(userId)
    .map(plain) as { id: number; name: string; invite_code: string; owner_id: number | null }[];
  const membersOf = db.prepare(
    `SELECT u.id, u.display_name, u.is_public,
            (SELECT COUNT(DISTINCT g.title_norm) FROM games g WHERE g.user_id = u.id) AS game_count
     FROM group_members m JOIN users u ON u.id = m.user_id
     WHERE m.group_id = ? ORDER BY u.display_name COLLATE NOCASE`,
  );
  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    invite_code: g.invite_code,
    is_owner: g.owner_id === userId,
    members: membersOf.all(g.id).map(plain) as GroupMember[],
  }));
}

function groupCount(userId: number): number {
  return (getDb().prepare("SELECT COUNT(*) AS c FROM group_members WHERE user_id = ?").get(userId) as { c: number }).c;
}

function addMember(groupId: number | bigint, userId: number) {
  getDb()
    .prepare("INSERT OR IGNORE INTO group_members(group_id, user_id, joined_at) VALUES(?, ?, ?)")
    .run(groupId, userId, Date.now());
}

export function createGroup(userId: number, rawName: string) {
  const name = rawName.trim().slice(0, 30);
  if (!name) throw new HttpError(400, "그룹 이름을 입력하세요.");
  if (groupCount(userId) >= MAX_GROUPS_PER_USER) {
    throw new HttpError(400, `그룹은 ${MAX_GROUPS_PER_USER}개까지 속할 수 있어요.`);
  }
  return tx(() => {
    const r = getDb()
      .prepare("INSERT INTO share_groups(name, invite_code, owner_id, created_at) VALUES(?, ?, ?, ?)")
      .run(name, newInviteCode(), userId, Date.now());
    addMember(r.lastInsertRowid, userId);
    return { id: Number(r.lastInsertRowid) };
  });
}

export function findGroupByCode(code: string): { id: number; name: string } | undefined {
  const c = code.trim();
  if (!c) return undefined;
  return getDb().prepare("SELECT id, name FROM share_groups WHERE invite_code = ?").get(c) as
    | { id: number; name: string }
    | undefined;
}

export function joinGroup(userId: number, code: string) {
  const g = findGroupByCode(code);
  if (!g) throw new HttpError(404, "초대코드가 올바르지 않습니다.");
  if (getDb().prepare("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?").get(g.id, userId)) {
    throw new HttpError(409, `이미 '${g.name}' 그룹에 들어가 있어요.`);
  }
  if (groupCount(userId) >= MAX_GROUPS_PER_USER) {
    throw new HttpError(400, `그룹은 ${MAX_GROUPS_PER_USER}개까지 속할 수 있어요.`);
  }
  addMember(g.id, userId);
  return { id: g.id, name: g.name };
}

/** 그룹 나가기. 마지막 멤버가 나가면 그룹을 지우고, 만든 사람이 나가면 남은 사람 중 가장 먼저 들어온 사람에게 넘긴다 */
export function leaveGroup(userId: number, groupId: number) {
  tx(() => {
    const db = getDb();
    const left = db.prepare("DELETE FROM group_members WHERE group_id = ? AND user_id = ?").run(groupId, userId).changes;
    if (!left) throw new HttpError(404, "속해 있지 않은 그룹입니다.");
    const next = db
      .prepare("SELECT user_id FROM group_members WHERE group_id = ? ORDER BY joined_at LIMIT 1")
      .get(groupId) as { user_id: number } | undefined;
    if (!next) {
      db.prepare("DELETE FROM share_groups WHERE id = ?").run(groupId);
    } else {
      db.prepare("UPDATE share_groups SET owner_id = ? WHERE id = ? AND (owner_id = ? OR owner_id IS NULL)").run(
        next.user_id,
        groupId,
        userId,
      );
    }
  });
}

/** 초대코드 재발급 (코드가 퍼졌을 때). 그룹을 만든 사람만 가능 */
export function regenerateCode(userId: number, groupId: number) {
  const r = getDb()
    .prepare("UPDATE share_groups SET invite_code = ? WHERE id = ? AND owner_id = ?")
    .run(newInviteCode(), groupId, userId);
  if (!r.changes) throw new HttpError(403, "그룹을 만든 사람만 코드를 바꿀 수 있어요.");
}
