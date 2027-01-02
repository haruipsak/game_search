import "server-only";
import { getDb, getMeta, plain } from "./db";
import { refreshGamePassCatalog } from "./platforms/gamepass";
import { sharesGroup, visibleUserSql } from "./groups";
import { hiddenSql, sharedSql } from "./sharing";
import { searchScore, squash } from "./searchText";

export type GameRow = {
  id: number;
  platform: string;
  title: string;
  title_norm: string;
  image_url: string | null;
  playtime_minutes: number | null;
  last_played_at: number | null;
  is_gamepass: number;
  manual: number;
  in_gamepass: number;
  /** 영어 이름 (모르면 null) */
  title_en: string | null;
  /** 검색용 이름들 (searchText.ts) */
  names: string;
  /** 그룹 사람들에게 숨긴 게임 */
  hidden: number;
  adult: number;
};

/** 게임 이름 사전에서 가져오는 값. games g 에 LEFT JOIN game_names n 을 붙여 쓴다 */
const NAMES = "COALESCE(n.search, g.title_norm) AS names";

/** 남에게 보여도 되는 게임만. games g 에 붙여 쓴다 */
const SHARED = sharedSql("g.user_id", "g.title_norm");

/** shared: 그룹 사람들에게 보이는 게임만 (남의 서재를 볼 때) */
export function getLibrary(userId: number, shared: boolean): GameRow[] {
  return getDb()
    .prepare(
      `SELECT g.id, g.platform, g.title, g.title_norm, COALESCE(n.image_url, g.image_url) AS image_url, n.title_en, ${NAMES}, g.playtime_minutes, g.last_played_at,
              g.is_gamepass, g.manual, ${hiddenSql("g.user_id", "g.title_norm")} AS hidden, COALESCE(n.adult, 0) AS adult,
              EXISTS(SELECT 1 FROM gamepass_catalog c WHERE c.title_norm = g.title_norm) AS in_gamepass
       FROM games g LEFT JOIN game_names n ON n.title_norm = g.title_norm WHERE g.user_id = ?${shared ? ` AND ${SHARED}` : ""} ORDER BY g.title COLLATE NOCASE`,
    )
    .all(userId).map(plain) as GameRow[];
}

export type HomeSummary = {
  /** 여러 플랫폼에 있는 같은 게임은 하나로 센 수 */
  gameCount: number;
  platforms: { platform: string; count: number }[];
  /** 최근에 한 게임 제목 (최대 3개) */
  recent: string[];
  gamepassCount: number;
  /** Game Pass 카탈로그 중 내 서재에도 있는 게임 수 */
  gamepassMine: number;
};

/** 홈 화면에 보여줄 요약 */
export function getHomeSummary(userId: number): HomeSummary {
  const db = getDb();
  const count = (sql: string, ...args: number[]) => (db.prepare(sql).get(...args) as { c: number }).c;
  return {
    gameCount: count("SELECT COUNT(DISTINCT title_norm) AS c FROM games WHERE user_id = ?", userId),
    platforms: db
      .prepare("SELECT platform, COUNT(DISTINCT title_norm) AS count FROM games WHERE user_id = ? GROUP BY platform ORDER BY count DESC")
      .all(userId)
      .map(plain) as HomeSummary["platforms"],
    recent: (
      db
        .prepare(
          `SELECT MIN(title) AS title FROM games WHERE user_id = ? AND last_played_at IS NOT NULL
           GROUP BY title_norm ORDER BY MAX(last_played_at) DESC LIMIT 3`,
        )
        .all(userId) as { title: string }[]
    ).map((r) => r.title),
    gamepassCount: count("SELECT COUNT(DISTINCT title_norm) AS c FROM gamepass_catalog"),
    gamepassMine: count(
      "SELECT COUNT(DISTINCT title_norm) AS c FROM games WHERE user_id = ? AND title_norm IN (SELECT title_norm FROM gamepass_catalog)",
      userId,
    ),
  };
}

export type AccountInfo = {
  id: number;
  platform: string;
  external_id: string | null;
  display_name: string | null;
  last_synced_at: number | null;
  last_error: string | null;
  game_count: number;
};

export function getAccounts(userId: number): AccountInfo[] {
  return getDb()
    .prepare(
      `SELECT a.id, a.platform, a.external_id, a.display_name, a.last_synced_at, a.last_error,
              (SELECT COUNT(*) FROM games g WHERE g.account_id = a.id) AS game_count
       FROM accounts a WHERE a.user_id = ? ORDER BY a.id`,
    )
    .all(userId).map(plain) as AccountInfo[];
}

export type Member = { id: number; username: string; display_name: string; is_public: number; game_count: number };

/** viewer 와 같은 그룹에 있는 사람(또는 본인)만 반환. 다른 그룹 사람은 존재 여부도 알 수 없게 한다 */
export function getMember(id: number, viewerId: number): Member | undefined {
  if (!sharesGroup(viewerId, id)) return undefined;
  const row = getDb()
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.is_public,
              (SELECT COUNT(DISTINCT g.title_norm) FROM games g WHERE g.user_id = u.id AND ${SHARED}) AS game_count
       FROM users u WHERE u.id = ?`,
    )
    .get(id) as Member | undefined;
  return row ? plain(row) : undefined;
}

export type OwnerHit = {
  title_norm: string;
  title: string;
  image_url: string | null;
  owners: { userId: number; name: string; platform: string; playtime: number | null; avatar: number | null }[];
  in_gamepass: boolean;
};

/** 나와 같은 그룹의 공개된 멤버 라이브러리에서 제목 검색 → 누가 어떤 플랫폼에 갖고 있는지 */
export function searchOwners(query: string, viewerId: number): OwnerHit[] {
  const needle = squash(query);
  if (!needle) return [];
  const rows = getDb()
    .prepare(
      `SELECT g.title_norm, g.title, COALESCE(n.image_url, g.image_url) AS image_url, ${NAMES}, g.platform, g.playtime_minutes, u.id AS user_id, u.display_name, u.avatar_updated_at
       FROM games g JOIN users u ON u.id = g.user_id LEFT JOIN game_names n ON n.title_norm = g.title_norm
       WHERE ${visibleUserSql("u")} AND ${SHARED} AND instr(COALESCE(n.search, g.title_norm), ?) > 0
       ORDER BY g.title COLLATE NOCASE LIMIT 2000`,
    )
    .all(viewerId, viewerId, needle).map(plain) as {
    title_norm: string;
    title: string;
    names: string;
    image_url: string | null;
    platform: string;
    playtime_minutes: number | null;
    user_id: number;
    display_name: string;
    avatar_updated_at: number | null;
  }[];

  const gp = new Set(
    (getDb().prepare("SELECT title_norm FROM gamepass_catalog").all().map(plain) as { title_norm: string }[]).map((r) => r.title_norm),
  );
  const map = new Map<string, OwnerHit>();
  const score = new Map<string, number>();
  for (const r of rows) {
    let hit = map.get(r.title_norm);
    if (!hit) {
      hit = { title_norm: r.title_norm, title: r.title, image_url: r.image_url, owners: [], in_gamepass: gp.has(r.title_norm) };
      map.set(r.title_norm, hit);
      score.set(r.title_norm, searchScore(r.names, needle));
    }
    if (!hit.image_url && r.image_url) hit.image_url = r.image_url;
    hit.owners.push({
      userId: r.user_id,
      name: r.display_name,
      platform: r.platform,
      playtime: r.playtime_minutes,
      avatar: r.avatar_updated_at,
    });
  }
  // 같은 사람이 여러 계정에 갖고 있어도 한 명으로 센다
  const people = (h: OwnerHit) => new Set(h.owners.map((o) => o.userId)).size;
  // 이름이 똑같은 게임을 맨 위에 (추천에서 고른 게임이 먼저 나오게)
  const exact = (h: OwnerHit) => Number(score.get(h.title_norm) === 3);
  return [...map.values()].sort((a, b) => exact(b) - exact(a) || people(b) - people(a) || a.title.localeCompare(b.title));
}

export type GameSuggestion = { key: string; title: string; sub: string | null; image: string | null };

/** 검색어 자동완성. 볼 수 있는 범위는 searchOwners 와 같다 */
export function suggestGames(query: string, viewerId: number, limit = 8): GameSuggestion[] {
  const needle = squash(query);
  if (!needle) return [];
  const rows = getDb()
    .prepare(
      `SELECT g.title_norm AS key, MIN(g.title) AS title, n.title_en, COALESCE(n.image_url, MAX(g.image_url)) AS image, ${NAMES},
              COUNT(DISTINCT g.user_id) AS owners
       FROM games g JOIN users u ON u.id = g.user_id LEFT JOIN game_names n ON n.title_norm = g.title_norm
       WHERE ${visibleUserSql("u")} AND ${SHARED} AND instr(COALESCE(n.search, g.title_norm), ?) > 0 GROUP BY g.title_norm`,
    )
    .all(viewerId, viewerId, needle) as { key: string; title: string; title_en: string | null; image: string | null; names: string; owners: number }[];
  return rows
    .map((r) => ({ r, score: searchScore(r.names, needle) }))
    .sort((a, b) => b.score - a.score || b.r.owners - a.r.owners || a.r.title.localeCompare(b.r.title, "ko"))
    .slice(0, limit)
    .map(({ r }) => ({ key: r.key, title: r.title, sub: r.title_en !== r.title ? r.title_en : null, image: r.image }));
}

export type GroupLibrary = {
  games: {
    title_norm: string;
    title: string;
    image_url: string | null;
    in_gamepass: boolean;
    owners: { userId: number; platforms: string[]; playtime: number }[];
  }[];
  /** 게임을 가진 사람들. groupIds 에는 viewer 도 속한 그룹만 담는다 */
  people: Record<number, { name: string; avatar: number | null; groupIds: number[] }>;
  /** viewer 가 속한 그룹 */
  groups: { id: number; name: string }[];
};

/** 나와 같은 그룹의 공개된 멤버(나 포함) 라이브러리를 게임별로 합친 목록. 볼 수 있는 범위는 searchOwners 와 같다 */
export function getGroupLibrary(viewerId: number): GroupLibrary {
  const db = getDb();
  const groups = db
    .prepare(
      `SELECT g.id, g.name FROM share_groups g JOIN group_members m ON m.group_id = g.id
       WHERE m.user_id = ? ORDER BY m.joined_at`,
    )
    .all(viewerId)
    .map(plain) as GroupLibrary["groups"];

  const people: GroupLibrary["people"] = {};
  const userRows = db
    .prepare(`SELECT u.id, u.display_name, u.avatar_updated_at FROM users u WHERE ${visibleUserSql("u")}`)
    .all(viewerId, viewerId) as { id: number; display_name: string; avatar_updated_at: number | null }[];
  for (const u of userRows) people[u.id] = { name: u.display_name, avatar: u.avatar_updated_at, groupIds: [] };
  const memberRows = db
    .prepare(
      `SELECT m.group_id, m.user_id FROM group_members m
       WHERE m.group_id IN (SELECT group_id FROM group_members WHERE user_id = ?)`,
    )
    .all(viewerId) as { group_id: number; user_id: number }[];
  for (const m of memberRows) people[m.user_id]?.groupIds.push(m.group_id);

  // 같은 사람이 여러 계정·플랫폼에 가진 같은 게임은 한 줄로
  const rows = db
    .prepare(
      `SELECT g.title_norm, MIN(g.title) AS title, COALESCE(n.image_url, MAX(g.image_url)) AS image_url, g.user_id,
              GROUP_CONCAT(DISTINCT g.platform) AS platforms, COALESCE(SUM(g.playtime_minutes), 0) AS playtime,
              (MAX(g.is_gamepass) OR EXISTS(SELECT 1 FROM gamepass_catalog c WHERE c.title_norm = g.title_norm)) AS in_gamepass
       FROM games g JOIN users u ON u.id = g.user_id LEFT JOIN game_names n ON n.title_norm = g.title_norm
       WHERE ${visibleUserSql("u")} AND ${SHARED}
       GROUP BY g.title_norm, g.user_id
       ORDER BY u.id = ? DESC, u.display_name COLLATE NOCASE`,
    )
    .all(viewerId, viewerId, viewerId) as {
    title_norm: string;
    title: string;
    image_url: string | null;
    user_id: number;
    platforms: string;
    playtime: number;
    in_gamepass: number;
  }[];
  const games = new Map<string, GroupLibrary["games"][number]>();
  for (const r of rows) {
    let g = games.get(r.title_norm);
    if (!g) {
      g = { title_norm: r.title_norm, title: r.title, image_url: null, in_gamepass: false, owners: [] };
      games.set(r.title_norm, g);
    }
    g.image_url ??= r.image_url;
    g.in_gamepass ||= !!r.in_gamepass;
    g.owners.push({ userId: r.user_id, platforms: r.platforms.split(","), playtime: r.playtime });
  }
  return { games: [...games.values()], people, groups };
}

export type GamePassRow = {
  product_id: string;
  title: string;
  title_norm: string;
  image_url: string | null;
  on_pc: number;
  on_console: number;
  title_en: string | null;
  names: string;
};

export async function getGamePass(): Promise<{ items: GamePassRow[]; updatedAt: number | null; error: string | null }> {
  let error: string | null = null;
  try {
    await refreshGamePassCatalog();
  } catch (e) {
    error = (e as Error).message;
  }
  const items = getDb()
    .prepare(`SELECT g.product_id, g.title, g.title_norm, g.image_url, g.on_pc, g.on_console, n.title_en, ${NAMES}
       FROM gamepass_catalog g LEFT JOIN game_names n ON n.title_norm = g.title_norm ORDER BY g.title`)
    .all().map(plain) as GamePassRow[];
  const ts = getMeta("gamepass_updated_at");
  return { items, updatedAt: ts ? Number(ts) : null, error };
}

/** 게임패스 게임별로 해당 게임을 가진(플레이한) 멤버 이름 */
export function getGamePassOwners(viewerId: number): Record<string, string[]> {
  const rows = getDb()
    .prepare(
      `SELECT DISTINCT g.title_norm, u.display_name FROM games g
       JOIN users u ON u.id = g.user_id
       JOIN gamepass_catalog c ON c.title_norm = g.title_norm
       WHERE ${visibleUserSql("u")} AND ${SHARED}`,
    )
    .all(viewerId, viewerId).map(plain) as { title_norm: string; display_name: string }[];
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.title_norm] ??= []).push(r.display_name);
  return out;
}
