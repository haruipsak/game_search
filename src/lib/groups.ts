import "server-only";
import { sharedSql } from "./sharing";
import { getDb, newInviteCode, plain, tx } from "./db";
import { HttpError } from "./auth";
import { normalizeDiscordInvite, parseTags, type GamerTags } from "./profile";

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

export type GroupMember = {
  id: number;
  display_name: string;
  is_public: number;
  game_count: number;
  avatar_updated_at: number | null;
  bio: string | null;
  /** 친구 추가 정보는 라이브러리 공개 여부와 상관없이 같은 그룹이면 보인다 */
  gamer_tags: GamerTags;
  /** 그룹을 만든 사람인지 */
  is_owner: boolean;
  /** 만든 사람에게 관리자 권한(그룹 이름·Discord 링크 변경, 멤버 내보내기)을 받았는지 */
  is_manager: boolean;
};
export type BannedMember = { id: number; display_name: string; banned_at: number };
export type MyGroup = {
  id: number;
  name: string;
  invite_code: string;
  /** 그룹의 Discord 서버 초대 링크 */
  discord_invite: string | null;
  is_owner: boolean;
  /** 내가 그룹 이름·Discord 링크를 바꿀 수 있는지 (만든 사람이거나 관리자) */
  can_manage: boolean;
  /** 내가 내보낼 수 있는 멤버 id (화면에서 '내보내기' 버튼을 보여줄 대상) */
  kickable_ids: number[];
  members: GroupMember[];
  /** 내보낸 사람 목록. 그룹을 만든 사람에게만 채워서 보낸다 */
  bans: BannedMember[];
};

type MemberRole = { id: number; is_owner: boolean; is_manager: boolean };

/**
 * actor 가 target 을 내보낼 수 있는지.
 * 만든 사람: 자기 자신 말고 누구나 / 관리자: 만든 사람과 다른 관리자를 뺀 일반 그룹원만
 */
function canKick(actor: MemberRole, target: MemberRole): boolean {
  if (actor.id === target.id || target.is_owner) return false;
  if (actor.is_owner) return true;
  return actor.is_manager && !target.is_manager;
}

export type GroupSummary = {
  id: number;
  name: string;
  member_count: number;
  /** 그룹에서 내 역할. 일반 그룹원이면 null */
  role: "만든 사람" | "관리자" | null;
  /** 목록에 사진을 보여줄 그룹원 몇 명 */
  preview: { id: number; display_name: string; avatar_updated_at: number | null }[];
};

/** 내가 속한 그룹 목록 (그룹원 전체는 getMyGroup 에서) */
export function listMyGroups(userId: number): GroupSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT g.id, g.name, g.owner_id, m.is_manager,
              (SELECT COUNT(*) FROM group_members c WHERE c.group_id = g.id) AS member_count
       FROM share_groups g JOIN group_members m ON m.group_id = g.id
       WHERE m.user_id = ? ORDER BY m.joined_at`,
    )
    .all(userId) as { id: number; name: string; owner_id: number | null; is_manager: number; member_count: number }[];
  const previewOf = db.prepare(
    `SELECT u.id, u.display_name, u.avatar_updated_at FROM group_members m JOIN users u ON u.id = m.user_id
     WHERE m.group_id = ? ORDER BY m.joined_at LIMIT 5`,
  );
  return rows.map((g) => ({
    id: g.id,
    name: g.name,
    member_count: g.member_count,
    role: g.owner_id === userId ? "만든 사람" : g.is_manager ? "관리자" : null,
    preview: previewOf.all(g.id).map(plain) as GroupSummary["preview"],
  }));
}

/** 내가 속한 그룹 하나와 그 멤버. 속해 있지 않으면 undefined */
export function getMyGroup(userId: number, groupId: number): MyGroup | undefined {
  const db = getDb();
  const g = db
    .prepare(
      `SELECT g.id, g.name, g.invite_code, g.owner_id, g.discord_invite FROM share_groups g
       JOIN group_members m ON m.group_id = g.id
       WHERE m.user_id = ? AND g.id = ?`,
    )
    .get(userId, groupId) as
    | { id: number; name: string; invite_code: string; owner_id: number | null; discord_invite: string | null }
    | undefined;
  if (!g) return undefined;
  const membersOf = db.prepare(
    `SELECT u.id, u.display_name, u.is_public, u.avatar_updated_at, u.bio, u.gamer_tags, m.is_manager,
            (SELECT COUNT(DISTINCT g.title_norm) FROM games g WHERE g.user_id = u.id AND ${sharedSql("g.user_id", "g.title_norm")}) AS game_count
     FROM group_members m JOIN users u ON u.id = m.user_id
     WHERE m.group_id = ? ORDER BY u.display_name COLLATE NOCASE`,
  );
  const bansOf = db.prepare(
    `SELECT u.id, u.display_name, b.banned_at FROM group_bans b JOIN users u ON u.id = b.user_id
     WHERE b.group_id = ? ORDER BY b.banned_at DESC`,
  );
  type Row = Omit<GroupMember, "gamer_tags" | "is_owner" | "is_manager"> & {
    gamer_tags: string | null;
    is_manager: number;
  };
  const members: GroupMember[] = (membersOf.all(g.id) as Row[]).map((m) => ({
    ...m,
    gamer_tags: parseTags(m.gamer_tags),
    is_owner: m.id === g.owner_id,
    is_manager: !!m.is_manager,
  }));
  const isOwner = g.owner_id === userId;
  const me = members.find((m) => m.id === userId);
  return {
    id: g.id,
    name: g.name,
    invite_code: g.invite_code,
    discord_invite: g.discord_invite,
    is_owner: isOwner,
    can_manage: isOwner || !!me?.is_manager,
    kickable_ids: me ? members.filter((t) => canKick(me, t)).map((t) => t.id) : [],
    members,
    bans: isOwner ? (bansOf.all(g.id).map(plain) as BannedMember[]) : [],
  };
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
  if (getDb().prepare("SELECT 1 FROM group_bans WHERE group_id = ? AND user_id = ?").get(g.id, userId)) {
    throw new HttpError(403, "이 그룹에서 내보내져서 다시 들어갈 수 없어요. 그룹을 만든 사람에게 문의하세요.");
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

/** 그룹을 만든 사람이거나 관리자 권한을 받은 그룹원인지 (UPDATE share_groups 의 WHERE 에 붙여 쓴다. userId 를 두 번 넘김) */
const CAN_MANAGE_SQL = `(owner_id = ? OR EXISTS (
  SELECT 1 FROM group_members m WHERE m.group_id = share_groups.id AND m.user_id = ? AND m.is_manager = 1))`;
const NO_MANAGE = "관리자 권한이 없어요. 그룹을 만든 사람에게 권한을 요청하세요.";

/** 그룹의 Discord 서버 초대 링크 등록/변경 (빈 값이면 삭제). 만든 사람 또는 관리자만 */
export function setGroupDiscord(userId: number, groupId: number, raw: string) {
  const v = raw.trim();
  const link = v ? normalizeDiscordInvite(v) : null;
  const r = getDb()
    .prepare(`UPDATE share_groups SET discord_invite = ? WHERE id = ? AND ${CAN_MANAGE_SQL}`)
    .run(link, groupId, userId, userId);
  if (!r.changes) throw new HttpError(403, NO_MANAGE);
}

/** 그룹 이름 변경. 만든 사람 또는 관리자만 */
export function renameGroup(userId: number, groupId: number, rawName: string) {
  const name = rawName.trim().slice(0, 30);
  if (!name) throw new HttpError(400, "그룹 이름을 입력하세요.");
  const r = getDb()
    .prepare(`UPDATE share_groups SET name = ? WHERE id = ? AND ${CAN_MANAGE_SQL}`)
    .run(name, groupId, userId, userId);
  if (!r.changes) throw new HttpError(403, NO_MANAGE);
}

function assertOwner(userId: number, groupId: number, message: string) {
  const ok = getDb().prepare("SELECT 1 FROM share_groups WHERE id = ? AND owner_id = ?").get(groupId, userId);
  if (!ok) throw new HttpError(403, message);
}

/** 그룹원에게 관리자 권한 주기/빼기. 그룹을 만든 사람만 가능 */
export function setManager(ownerId: number, groupId: number, memberId: number, allow: boolean) {
  assertOwner(ownerId, groupId, "그룹을 만든 사람만 관리자를 정할 수 있어요.");
  if (memberId === ownerId) throw new HttpError(400, "그룹을 만든 사람은 이미 모든 권한이 있어요.");
  const r = getDb()
    .prepare("UPDATE group_members SET is_manager = ? WHERE group_id = ? AND user_id = ?")
    .run(allow ? 1 : 0, groupId, memberId);
  if (!r.changes) throw new HttpError(404, "그룹원이 아니에요.");
}

function roleOf(groupId: number, userId: number): MemberRole | undefined {
  const r = getDb()
    .prepare(
      `SELECT m.is_manager, (g.owner_id = m.user_id) AS is_owner FROM group_members m
       JOIN share_groups g ON g.id = m.group_id WHERE m.group_id = ? AND m.user_id = ?`,
    )
    .get(groupId, userId) as { is_manager: number; is_owner: number } | undefined;
  return r ? { id: userId, is_owner: !!r.is_owner, is_manager: !!r.is_manager } : undefined;
}

/** 그룹원 내보내기. 내보낸 사람은 같은 그룹 초대코드로 다시 들어올 수 없다 */
export function kickMember(actorId: number, groupId: number, targetId: number) {
  tx(() => {
    const actor = roleOf(groupId, actorId);
    if (!actor) throw new HttpError(404, "속해 있지 않은 그룹입니다.");
    const target = roleOf(groupId, targetId);
    if (!target) throw new HttpError(404, "그룹원이 아니에요.");
    if (!canKick(actor, target)) {
      throw new HttpError(
        403,
        target.is_owner
          ? "그룹을 만든 사람은 내보낼 수 없어요."
          : actor.is_manager
            ? "관리자끼리는 서로 내보낼 수 없어요."
            : NO_MANAGE,
      );
    }
    const db = getDb();
    db.prepare("DELETE FROM group_members WHERE group_id = ? AND user_id = ?").run(groupId, targetId);
    db.prepare(
      "INSERT OR REPLACE INTO group_bans(group_id, user_id, banned_by, banned_at) VALUES(?, ?, ?, ?)",
    ).run(groupId, targetId, actorId, Date.now());
  });
}

/** 내보낸 사람의 차단 해제 (다시 초대코드로 들어올 수 있게). 그룹을 만든 사람만 가능 */
export function unbanMember(ownerId: number, groupId: number, targetId: number) {
  assertOwner(ownerId, groupId, "그룹을 만든 사람만 차단을 풀 수 있어요.");
  getDb().prepare("DELETE FROM group_bans WHERE group_id = ? AND user_id = ?").run(groupId, targetId);
}
