import "server-only";
import { notFound } from "next/navigation";
import { getDb, plain, tx } from "./db";
import { maxUsers } from "./groups";
import { pageUser } from "./page";
import { HttpError, type User } from "./auth";

/** 사이트 관리자(첫 가입자) 전용 페이지용. 관리자가 아니면 페이지가 없는 것처럼 404 */
export async function pageAdmin(): Promise<User> {
  const user = await pageUser();
  if (!user.is_admin) notFound();
  return user;
}

export type AdminUser = {
  id: number;
  username: string;
  display_name: string;
  is_admin: boolean;
  is_public: boolean;
  created_at: number;
  avatar_updated_at: number | null;
  game_count: number;
  /** 연결한 플랫폼 (중복 없이) */
  platforms: string[];
  /** 로그인 상태가 남아 있는 세션의 가장 늦은 만료 시각 (최근 접속 추정용, 없으면 null) */
  session_expires_at: number | null;
  groups: { id: number; name: string }[];
};

export type AdminGroup = {
  id: number;
  name: string;
  invite_code: string;
  created_at: number;
  discord_invite: string | null;
  owner: { id: number; display_name: string } | null;
  members: { id: number; display_name: string; avatar_updated_at: number | null; role: "owner" | "manager" | "member"; joined_at: number }[];
  ban_count: number;
};

export type AdminOverview = { maxUsers: number; users: AdminUser[]; groups: AdminGroup[] };

/** 가입자 전체, 그룹 전체와 그룹 멤버. 토큰·비밀번호 같은 민감 정보는 읽지 않는다 */
export function getAdminOverview(): AdminOverview {
  const db = getDb();
  type UserRow = Omit<AdminUser, "is_admin" | "is_public" | "platforms" | "groups"> & {
    is_admin: number;
    is_public: number;
    platforms: string | null;
  };
  const userRows = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.is_admin, u.is_public, u.created_at, u.avatar_updated_at,
              (SELECT COUNT(DISTINCT g.title_norm) FROM games g WHERE g.user_id = u.id) AS game_count,
              (SELECT GROUP_CONCAT(DISTINCT a.platform) FROM accounts a WHERE a.user_id = u.id) AS platforms,
              (SELECT MAX(s.expires_at) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?) AS session_expires_at
       FROM users u ORDER BY u.created_at`,
    )
    .all(Date.now())
    .map(plain) as UserRow[];

  const memberRows = db
    .prepare(
      `SELECT m.group_id, m.user_id, m.is_manager, m.joined_at, u.display_name, u.avatar_updated_at
       FROM group_members m JOIN users u ON u.id = m.user_id
       ORDER BY m.joined_at`,
    )
    .all()
    .map(plain) as {
    group_id: number;
    user_id: number;
    is_manager: number;
    joined_at: number;
    display_name: string;
    avatar_updated_at: number | null;
  }[];

  const groupRows = db
    .prepare(
      `SELECT g.id, g.name, g.invite_code, g.created_at, g.discord_invite, g.owner_id, o.display_name AS owner_name,
              (SELECT COUNT(*) FROM group_bans b WHERE b.group_id = g.id) AS ban_count
       FROM share_groups g LEFT JOIN users o ON o.id = g.owner_id
       ORDER BY g.created_at`,
    )
    .all()
    .map(plain) as {
    id: number;
    name: string;
    invite_code: string;
    created_at: number;
    discord_invite: string | null;
    owner_id: number | null;
    owner_name: string | null;
    ban_count: number;
  }[];

  const groups: AdminGroup[] = groupRows.map((g) => ({
    id: g.id,
    name: g.name,
    invite_code: g.invite_code,
    created_at: g.created_at,
    discord_invite: g.discord_invite,
    owner: g.owner_id && g.owner_name ? { id: g.owner_id, display_name: g.owner_name } : null,
    ban_count: g.ban_count,
    members: memberRows
      .filter((m) => m.group_id === g.id)
      .map((m) => ({
        id: m.user_id,
        display_name: m.display_name,
        avatar_updated_at: m.avatar_updated_at,
        joined_at: m.joined_at,
        role: m.user_id === g.owner_id ? "owner" : m.is_manager ? "manager" : "member",
      })),
  }));
  const groupName = new Map(groups.map((g) => [g.id, g.name]));

  const users: AdminUser[] = userRows.map((u) => ({
    ...u,
    is_admin: !!u.is_admin,
    is_public: !!u.is_public,
    platforms: u.platforms ? u.platforms.split(",") : [],
    groups: memberRows
      .filter((m) => m.user_id === u.id)
      .map((m) => ({ id: m.group_id, name: groupName.get(m.group_id) ?? "" })),
  }));

  return { maxUsers: maxUsers(), users, groups };
}

// ───────── 정리 기능 (사이트 관리자 전용, API 에서 관리자 확인 후 호출) ─────────

/** 그룹을 만든 사람 바꾸기. 새 주인은 그룹 멤버여야 한다 */
export function adminSetOwner(groupId: number, userId: number) {
  tx(() => {
    const db = getDb();
    if (!db.prepare("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?").get(groupId, userId)) {
      throw new HttpError(400, "그룹 멤버에게만 넘길 수 있어요.");
    }
    const r = db.prepare("UPDATE share_groups SET owner_id = ? WHERE id = ?").run(userId, groupId);
    if (!r.changes) throw new HttpError(404, "없는 그룹이에요.");
    // 만든 사람은 원래 모든 권한이 있으니 관리자 표시는 지운다
    db.prepare("UPDATE group_members SET is_manager = 0 WHERE group_id = ? AND user_id = ?").run(groupId, userId);
  });
}

/** 그룹 삭제. 멤버십·차단 기록도 같이 지워지고, 멤버의 계정은 그대로 남는다 */
export function adminDeleteGroup(groupId: number) {
  const r = getDb().prepare("DELETE FROM share_groups WHERE id = ?").run(groupId);
  if (!r.changes) throw new HttpError(404, "없는 그룹이에요.");
}

/**
 * 가입자 삭제. 연결 계정·게임·세션·프로필이 모두 지워진다 (되돌릴 수 없음).
 * 이 사람이 만든 그룹은 가장 먼저 들어온 다른 멤버에게 넘기고, 남는 멤버가 없으면 그룹을 지운다
 */
export function adminDeleteUser(adminId: number, userId: number) {
  if (userId === adminId) throw new HttpError(400, "자기 자신은 삭제할 수 없어요.");
  tx(() => {
    const db = getDb();
    const target = db.prepare("SELECT is_admin FROM users WHERE id = ?").get(userId) as { is_admin: number } | undefined;
    if (!target) throw new HttpError(404, "없는 가입자예요.");
    if (target.is_admin) throw new HttpError(400, "사이트 관리자는 삭제할 수 없어요.");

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
  });
}
