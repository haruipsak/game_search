import "server-only";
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
  /** 만든 사람에게 Discord 링크 변경 권한을 받았는지 */
  can_manage_discord: boolean;
  /** 만든 사람에게 멤버 내보내기 권한을 받았는지 */
  can_kick: boolean;
};
export type BannedMember = { id: number; display_name: string; banned_at: number };
export type MyGroup = {
  id: number;
  name: string;
  invite_code: string;
  /** 그룹의 Discord 서버 초대 링크 */
  discord_invite: string | null;
  is_owner: boolean;
  /** 내가 Discord 링크를 바꿀 수 있는지 (만든 사람이거나 권한을 받은 사람) */
  can_edit_discord: boolean;
  /** 내가 내보낼 수 있는 멤버 id (화면에서 '내보내기' 버튼을 보여줄 대상) */
  kickable_ids: number[];
  members: GroupMember[];
  /** 내보낸 사람 목록. 그룹을 만든 사람에게만 채워서 보낸다 */
  bans: BannedMember[];
};

type MemberRole = { is_owner: boolean; can_kick: boolean };

/**
 * actor 가 target 을 내보낼 수 있는지.
 * 만든 사람: 자기 자신 말고 누구나 / 내보내기 권한 받은 사람: 만든 사람과 같은 권한자를 뺀 일반 그룹원만
 */
function canKick(actor: MemberRole & { id: number }, target: MemberRole & { id: number }): boolean {
  if (actor.id === target.id || target.is_owner) return false;
  if (actor.is_owner) return true;
  return actor.can_kick && !target.can_kick;
}

/** 내가 속한 그룹들과 각 그룹의 멤버 */
export function getMyGroups(userId: number): MyGroup[] {
  const db = getDb();
  const groups = db
    .prepare(
      `SELECT g.id, g.name, g.invite_code, g.owner_id, g.discord_invite FROM share_groups g
       JOIN group_members m ON m.group_id = g.id
       WHERE m.user_id = ? ORDER BY m.joined_at`,
    )
    .all(userId)
    .map(plain) as { id: number; name: string; invite_code: string; owner_id: number | null; discord_invite: string | null }[];
  const membersOf = db.prepare(
    `SELECT u.id, u.display_name, u.is_public, u.avatar_updated_at, u.bio, u.gamer_tags, m.can_manage_discord, m.can_kick,
            (SELECT COUNT(DISTINCT g.title_norm) FROM games g WHERE g.user_id = u.id) AS game_count
     FROM group_members m JOIN users u ON u.id = m.user_id
     WHERE m.group_id = ? ORDER BY u.display_name COLLATE NOCASE`,
  );
  const bansOf = db.prepare(
    `SELECT u.id, u.display_name, b.banned_at FROM group_bans b JOIN users u ON u.id = b.user_id
     WHERE b.group_id = ? ORDER BY b.banned_at DESC`,
  );
  type Row = Omit<GroupMember, "gamer_tags" | "is_owner" | "can_manage_discord" | "can_kick"> & {
    gamer_tags: string | null;
    can_manage_discord: number;
    can_kick: number;
  };
  return groups.map((g) => {
    const members: GroupMember[] = (membersOf.all(g.id) as Row[]).map((m) => ({
      ...m,
      gamer_tags: parseTags(m.gamer_tags),
      is_owner: m.id === g.owner_id,
      can_manage_discord: !!m.can_manage_discord,
      can_kick: !!m.can_kick,
    }));
    const isOwner = g.owner_id === userId;
    const me = members.find((m) => m.id === userId);
    return {
      id: g.id,
      name: g.name,
      invite_code: g.invite_code,
      discord_invite: g.discord_invite,
      is_owner: isOwner,
      can_edit_discord: isOwner || !!me?.can_manage_discord,
      kickable_ids: me ? members.filter((t) => canKick(me, t)).map((t) => t.id) : [],
      members,
      bans: isOwner ? (bansOf.all(g.id).map(plain) as BannedMember[]) : [],
    };
  });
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

/**
 * 그룹의 Discord 서버 초대 링크 등록/변경 (빈 값이면 삭제).
 * 그룹을 만든 사람, 또는 만든 사람에게 권한을 받은 그룹원만 가능
 */
export function setGroupDiscord(userId: number, groupId: number, raw: string) {
  const v = raw.trim();
  const link = v ? normalizeDiscordInvite(v) : null;
  const r = getDb()
    .prepare(
      `UPDATE share_groups SET discord_invite = ? WHERE id = ? AND (owner_id = ? OR EXISTS (
         SELECT 1 FROM group_members m WHERE m.group_id = share_groups.id AND m.user_id = ? AND m.can_manage_discord = 1))`,
    )
    .run(link, groupId, userId, userId);
  if (!r.changes) throw new HttpError(403, "Discord 서버 링크를 바꿀 권한이 없어요. 그룹을 만든 사람에게 권한을 요청하세요.");
}

function assertOwner(userId: number, groupId: number, message: string) {
  const ok = getDb().prepare("SELECT 1 FROM share_groups WHERE id = ? AND owner_id = ?").get(groupId, userId);
  if (!ok) throw new HttpError(403, message);
}

/** 그룹원이 받을 수 있는 권한. 컬럼 이름은 여기서만 정해서 SQL 에 넣는다 (사용자 입력이 컬럼명이 되지 않게) */
const PERMISSIONS = { discord: "can_manage_discord", kick: "can_kick" } as const;
export type Permission = keyof typeof PERMISSIONS;
export function isPermission(p: unknown): p is Permission {
  return typeof p === "string" && Object.prototype.hasOwnProperty.call(PERMISSIONS, p);
}

/** 그룹원에게 권한 주기/빼기 (Discord 링크 변경, 멤버 내보내기). 그룹을 만든 사람만 가능 */
export function setMemberPermission(ownerId: number, groupId: number, memberId: number, perm: Permission, allow: boolean) {
  assertOwner(ownerId, groupId, "그룹을 만든 사람만 권한을 줄 수 있어요.");
  if (memberId === ownerId) throw new HttpError(400, "그룹을 만든 사람은 이미 모든 권한이 있어요.");
  const r = getDb()
    .prepare(`UPDATE group_members SET ${PERMISSIONS[perm]} = ? WHERE group_id = ? AND user_id = ?`)
    .run(allow ? 1 : 0, groupId, memberId);
  if (!r.changes) throw new HttpError(404, "그룹원이 아니에요.");
}

function roleOf(groupId: number, userId: number): (MemberRole & { id: number }) | undefined {
  const r = getDb()
    .prepare(
      `SELECT m.can_kick, (g.owner_id = m.user_id) AS is_owner FROM group_members m
       JOIN share_groups g ON g.id = m.group_id WHERE m.group_id = ? AND m.user_id = ?`,
    )
    .get(groupId, userId) as { can_kick: number; is_owner: number } | undefined;
  return r ? { id: userId, is_owner: !!r.is_owner, can_kick: !!r.can_kick } : undefined;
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
          : actor.can_kick
            ? "내보내기 권한이 있는 사람끼리는 서로 내보낼 수 없어요."
            : "내보내기 권한이 없어요. 그룹을 만든 사람에게 권한을 요청하세요.",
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
