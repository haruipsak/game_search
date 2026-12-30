import "server-only";
import { notFound } from "next/navigation";
import { getDb, plain } from "./db";
import { maxUsers } from "./groups";
import { pageUser } from "./page";
import type { User } from "./auth";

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
