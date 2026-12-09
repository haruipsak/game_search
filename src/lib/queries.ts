import "server-only";
import { getDb, getMeta, plain } from "./db";
import { refreshGamePassCatalog } from "./platforms/gamepass";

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
};

export function getLibrary(userId: number): GameRow[] {
  return getDb()
    .prepare(
      `SELECT g.id, g.platform, g.title, g.title_norm, g.image_url, g.playtime_minutes, g.last_played_at,
              g.is_gamepass, g.manual,
              EXISTS(SELECT 1 FROM gamepass_catalog c WHERE c.title_norm = g.title_norm) AS in_gamepass
       FROM games g WHERE g.user_id = ? ORDER BY g.title COLLATE NOCASE`,
    )
    .all(userId).map(plain) as GameRow[];
}

export type AccountInfo = {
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
      `SELECT a.platform, a.external_id, a.display_name, a.last_synced_at, a.last_error,
              (SELECT COUNT(*) FROM games g WHERE g.user_id = a.user_id AND g.platform = a.platform) AS game_count
       FROM accounts a WHERE a.user_id = ?`,
    )
    .all(userId).map(plain) as AccountInfo[];
}

export type Member = { id: number; username: string; display_name: string; is_public: number; game_count: number };

export function getMembers(): Member[] {
  return getDb()
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.is_public,
              (SELECT COUNT(DISTINCT g.title_norm) FROM games g WHERE g.user_id = u.id) AS game_count
       FROM users u ORDER BY u.display_name COLLATE NOCASE`,
    )
    .all().map(plain) as Member[];
}

export function getMember(id: number): Member | undefined {
  return getMembers().find((m) => m.id === id);
}

export type OwnerHit = {
  title_norm: string;
  title: string;
  image_url: string | null;
  owners: { userId: number; name: string; platform: string; playtime: number | null }[];
  in_gamepass: boolean;
};

/** 공개된 모든 멤버 라이브러리에서 제목 검색 → 누가 어떤 플랫폼에 갖고 있는지 */
export function searchOwners(query: string, viewerId: number): OwnerHit[] {
  const q = query.trim();
  if (!q) return [];
  const rows = getDb()
    .prepare(
      `SELECT g.title_norm, g.title, g.image_url, g.platform, g.playtime_minutes, u.id AS user_id, u.display_name
       FROM games g JOIN users u ON u.id = g.user_id
       WHERE (u.is_public = 1 OR u.id = ?) AND g.title LIKE ? ESCAPE '\\'
       ORDER BY g.title COLLATE NOCASE LIMIT 2000`,
    )
    .all(viewerId, `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`).map(plain) as {
    title_norm: string;
    title: string;
    image_url: string | null;
    platform: string;
    playtime_minutes: number | null;
    user_id: number;
    display_name: string;
  }[];

  const gp = new Set(
    (getDb().prepare("SELECT title_norm FROM gamepass_catalog").all().map(plain) as { title_norm: string }[]).map((r) => r.title_norm),
  );
  const map = new Map<string, OwnerHit>();
  for (const r of rows) {
    let hit = map.get(r.title_norm);
    if (!hit) {
      hit = { title_norm: r.title_norm, title: r.title, image_url: r.image_url, owners: [], in_gamepass: gp.has(r.title_norm) };
      map.set(r.title_norm, hit);
    }
    if (!hit.image_url && r.image_url) hit.image_url = r.image_url;
    hit.owners.push({ userId: r.user_id, name: r.display_name, platform: r.platform, playtime: r.playtime_minutes });
  }
  return [...map.values()].sort((a, b) => b.owners.length - a.owners.length || a.title.localeCompare(b.title));
}

export type GamePassRow = {
  product_id: string;
  title: string;
  title_norm: string;
  image_url: string | null;
  on_pc: number;
  on_console: number;
};

export async function getGamePass(): Promise<{ items: GamePassRow[]; updatedAt: number | null; error: string | null }> {
  let error: string | null = null;
  try {
    await refreshGamePassCatalog();
  } catch (e) {
    error = (e as Error).message;
  }
  const items = getDb()
    .prepare("SELECT product_id, title, title_norm, image_url, on_pc, on_console FROM gamepass_catalog ORDER BY title")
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
       WHERE u.is_public = 1 OR u.id = ?`,
    )
    .all(viewerId).map(plain) as { title_norm: string; display_name: string }[];
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.title_norm] ??= []).push(r.display_name);
  return out;
}
