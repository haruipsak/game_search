import "server-only";
import { getDb, plain } from "./db";
import { getLongestSessions } from "./discordPlay";
import { sharesGroup } from "./groups";
import { rankedUsers, sharedSql } from "./sharing";
import { TITLE_KEYS, type TitleKey } from "./titles";

/** 순위표에 보여줄 사람 수. 놀림거리가 되지 않게 아래 순위는 보여주지 않는다 */
const TOP_PEOPLE = 3;
const TOP_GAMES = 10;
/** 혼자서 1위를 하는 일이 없게, 순위를 매기는 데 필요한 최소 인원 */
export const MIN_PEOPLE = 2;

export type RankedPerson = { id: number; name: string; avatar: number | null; value: number; rank: number; /** 값 옆에 보여줄 게임 이름 */ game?: string };
export type RankedGame = {
  title_norm: string;
  title: string;
  image_url: string | null;
  players: number;
  minutes: number;
  /** 제일 오래 한 사람. 플레이 시간 기록이 없으면 null */
  top: { name: string; minutes: number } | null;
};
export type GroupRanking = {
  /** 순위에 들어가는 사람 수 (라이브러리를 공개한 그룹원) */
  people: number;
  boards: Record<TitleKey, RankedPerson[]>;
  games: RankedGame[];
};

/**
 * 그룹원별·게임별로 한 줄씩 (여러 플랫폼·계정에 있는 같은 게임은 하나로).
 *  - owned   : 구독(Game Pass, PS Plus)이 아닌 것으로 하나라도 갖고 있음
 *  - played  : 해본 기록이 있음 (Xbox 는 해본 게임만 불러오므로 항상 해본 것)
 *  - backlog : 안 해봤는지 알 수 있는 플랫폼(Steam·Epic·PlayStation)에서 갖고 있음.
 *              플레이 기록이 하나도 없는 계정은 기록을 비공개로 했거나 못 불러온 것이라 뺀다
 */
const perGame = (users: string) => `
WITH members AS (${users}), rows AS (
  SELECT g.user_id, g.account_id, g.title_norm, g.title, g.manual, g.platform,
         COALESCE(g.playtime_minutes, 0) AS minutes,
         (g.is_gamepass = 0 AND COALESCE(g.is_psplus, 0) = 0) AS owned,
         (COALESCE(g.playtime_minutes, 0) > 0 OR g.last_played_at IS NOT NULL OR (g.platform = 'xbox' AND g.manual = 0)) AS played
  FROM games g WHERE g.user_id IN (SELECT id FROM members) AND ${sharedSql("g.user_id", "g.title_norm")}
), known AS (
  SELECT account_id FROM rows WHERE platform IN ('steam', 'epic', 'psn') GROUP BY account_id HAVING MAX(played) = 1
), per_game AS MATERIALIZED (
  SELECT user_id, title_norm, MIN(title) AS title,
         SUM(minutes) AS minutes, MAX(owned) AS owned, MAX(played) AS played,
         MAX(owned AND manual = 0 AND account_id IN (SELECT account_id FROM known)) AS backlog
  FROM rows GROUP BY user_id, title_norm
)`;

/** 순위에 들어가는 사람 수. groupId 가 null 이면 전체 순위 */
function countPeople(groupId: number | null): number {
  const users = rankedUsers(groupId);
  return (getDb().prepare(`SELECT COUNT(*) AS c FROM (${users.sql})`).get(...users.args) as { c: number }).c;
}

/** 그룹 랭킹. 볼 수 있는 사람인지(그 그룹의 멤버인지)는 호출하는 쪽에서 확인한다 */
export function getGroupRanking(groupId: number): GroupRanking {
  const people = countPeople(groupId);
  return { people, boards: getBoards(groupId), games: people < MIN_PEOPLE ? [] : getTopGames(groupId) };
}

/** 칭호별 순위표 */
export function getBoards(groupId: number): GroupRanking["boards"] {
  const all = rankAll(groupId);
  for (const key of TITLE_KEYS) all[key] = all[key].slice(0, TOP_PEOPLE);
  return all;
}

export type SiteRankedPerson = Omit<RankedPerson, "game"> & { /** 프로필을 볼 수 있는 사이인지 (본인이거나 같은 그룹) */ known: boolean };
export type SiteRanking = {
  people: number;
  /** 상위 몇 명. 그 밖의 순위는 본인 것만 mine 에 담는다 */
  boards: Record<TitleKey, { top: SiteRankedPerson[]; mine: { rank: number; value: number } | null }>;
};

/**
 * 홈에 보여주는 전체 순위. 참여를 켠 사람만 들어간다.
 * 같은 그룹이 아닌 사람은 표시 이름과 기록만 보여준다 (id·사진·게임 이름은 화면으로 보내지 않는다)
 */
export function getSiteRanking(viewerId: number): SiteRanking {
  const all = rankAll(null);
  const known = new Map<number, boolean>();
  const isKnown = (id: number) => known.get(id) ?? (known.set(id, sharesGroup(viewerId, id)), known.get(id)!);
  const board = (list: RankedPerson[]) => {
    const mine = list.find((p) => p.id === viewerId);
    return {
      top: list.slice(0, TOP_PEOPLE).map((p) => {
        const k = isKnown(p.id);
        return { id: k ? p.id : 0, name: p.name, avatar: k ? p.avatar : null, value: p.value, rank: p.rank, known: k };
      }),
      mine: mine && mine.rank > TOP_PEOPLE ? { rank: mine.rank, value: mine.value } : null,
    };
  };
  return {
    people: countPeople(null),
    boards: { rich: board(all.rich), collector: board(all.collector), crazy: board(all.crazy), power: board(all.power) },
  };
}

/** 칭호별로 모든 사람의 순위. groupId 가 null 이면 전체 순위 */
function rankAll(groupId: number | null): GroupRanking["boards"] {
  const users = rankedUsers(groupId);
  if (countPeople(groupId) < MIN_PEOPLE) return { rich: [], collector: [], crazy: [], power: [] };
  const totals = getDb()
    .prepare(
      `${perGame(users.sql)}
       SELECT u.id, u.display_name AS name, u.avatar_updated_at AS avatar,
              SUM(p.owned) AS rich, SUM(p.backlog AND NOT p.played) AS collector, SUM(p.minutes) AS crazy
       FROM per_game p JOIN users u ON u.id = p.user_id GROUP BY u.id`,
    )
    .all(...users.args) as ({ id: number; name: string; avatar: number | null } & Record<Exclude<TitleKey, "power">, number>)[];
  // 칭호는 한 명만 받도록 동점이면 플레이 시간(미친왕은 게임 수)이 많은 사람, 그래도 같으면 먼저 가입한 사람이 위로 간다
  const board = (key: Exclude<TitleKey, "power">, tie: Exclude<TitleKey, "power">): RankedPerson[] =>
    totals
      .filter((t) => t[key] > 0)
      .sort((a, b) => b[key] - a[key] || b[tie] - a[tie] || a.id - b.id)
      .map((t, i) => ({ id: t.id, name: t.name, avatar: t.avatar, value: t[key], rank: i + 1 }));
  // 접속 시간은 게임을 켜 둔 시간이라 플레이 시간(미친왕)과 섞지 않는다. 같으면 먼저 가입한 사람이 위
  const power = getLongestSessions(groupId)
    .sort((a, b) => b.minutes - a.minutes || a.id - b.id)
    .map((t, i) => ({ id: t.id, name: t.name, avatar: t.avatar, value: t.minutes, rank: i + 1, game: t.game }));
  return { power, rich: board("rich", "crazy"), collector: board("collector", "crazy"), crazy: board("crazy", "rich") };
}

/** 해본 사람이 많은 순, 같으면 다 합친 플레이 시간 순 */
function getTopGames(groupId: number): RankedGame[] {
  const users = rankedUsers(groupId);
  const rows = getDb()
    .prepare(
      // SQLite 는 MAX() 를 하나만 쓰면 나머지 컬럼(name, title)을 그 최댓값이 있는 줄에서 가져온다
      `${perGame(users.sql)}
       SELECT p.title_norm, p.title, COUNT(*) AS players, SUM(p.minutes) AS minutes, MAX(p.minutes) AS top_minutes, u.display_name AS name
       FROM per_game p JOIN users u ON u.id = p.user_id WHERE p.played = 1
       GROUP BY p.title_norm ORDER BY players DESC, minutes DESC, p.title_norm LIMIT ${TOP_GAMES}`,
    )
    .all(...users.args)
    .map(plain) as (Omit<RankedGame, "top" | "image_url"> & { top_minutes: number; name: string })[];
  const imageOf = getDb().prepare(
    `SELECT MAX(g.image_url) AS url FROM games g JOIN group_members m ON m.user_id = g.user_id AND m.group_id = ?
     JOIN users u ON u.id = g.user_id AND u.is_public = 1 WHERE g.title_norm = ?`,
  );
  const nameImage = getDb().prepare("SELECT image_url FROM game_names WHERE title_norm = ?");
  return rows.map(({ top_minutes, name, ...g }) => ({
    ...g,
    image_url:
      (nameImage.get(g.title_norm) as { image_url: string | null } | undefined)?.image_url ??
      (imageOf.get(groupId, g.title_norm) as { url: string | null }).url,
    top: top_minutes > 0 ? { name, minutes: top_minutes } : null,
  }));
}

/** 순위표에서 1위인 사람들의 칭호 */
export function titleHolders(boards: GroupRanking["boards"]): Record<number, TitleKey[]> {
  const out: Record<number, TitleKey[]> = {};
  for (const key of TITLE_KEYS) for (const p of boards[key]) if (p.rank === 1) (out[p.id] ??= []).push(key);
  return out;
}

export type EarnedTitle = { group: string; title: TitleKey };

/** 어떤 사람이 받은 칭호. viewer 도 속한 그룹의 것만 (다른 그룹에 있다는 사실이 드러나지 않게) */
export function getEarnedTitles(userId: number, viewerId: number): EarnedTitle[] {
  const groups = getDb()
    .prepare(
      `SELECT g.id, g.name FROM share_groups g
       JOIN group_members a ON a.group_id = g.id AND a.user_id = ?
       JOIN group_members b ON b.group_id = g.id AND b.user_id = ?
       ORDER BY b.joined_at`,
    )
    .all(userId, viewerId) as { id: number; name: string }[];
  return groups.flatMap((g) => (titleHolders(getBoards(g.id))[userId] ?? []).map((title) => ({ group: g.name, title })));
}
