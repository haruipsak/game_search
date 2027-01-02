import "server-only";
import { getDb, getMeta, normalizeTitle, setMeta, tx } from "./db";
import { squash } from "./searchText";

/**
 * 게임 이름 사전. 플랫폼마다 이름의 언어가 달라서, 같은 게임은 영어 이름으로 만든 키(title_norm)로 묶고
 * 화면에는 한국어 이름을 보여준다. 모든 사용자가 같이 쓰는 정보라 누가 가진 게임인지는 담지 않는다.
 */

export const hasHangul = (s: string | null | undefined): s is string => !!s && /[가-힣]/.test(s);

/** 한국어 이름을 어디서 얻었는지. 숫자가 작을수록 우선 (플랫폼이 준 정식 이름 → 위키데이터) */
export const KO_OFFICIAL = 0;
export const KO_WIKI = 1;

/** 판매용 표기를 떼고 한국어 이름만 남긴다. 한글이 없으면 null */
export function cleanKorean(ko: string | null | undefined): string | null {
  if (!hasHangul(ko)) return null;
  let s = ko
    .replace(/[™®©℠]/g, "")
    .replace(/\((?:비디오 게임|게임|windows(?: 10)?용?|pc용?|ps4(?: ?& ?ps5)?|ps5|게임 프리뷰|game preview)\)/gi, " ")
    .replace(/(?:-\s*)?(?:스탠다드|스탠더드|표준)\s*에디션/g, " ")
    // "룬스케이프 (RuneScape)" 처럼 괄호에 영어 이름을 한 번 더 적은 것
    .replace(/\(([^()]*)\)\s*$/, (m, inner: string) => (hasHangul(inner) || !/[a-z]/i.test(inner) ? m : " "));
  // "Palworld / 팰월드" 처럼 두 이름을 같이 적은 것
  const parts = s.split(/\s+[/|]\s+/);
  if (parts.length === 2 && parts.filter(hasHangul).length === 1) s = parts.find(hasHangul)!;
  s = s
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[‘'"“](.+)[’'"”]$/, "$1");
  return hasHangul(s) ? s : null;
}

const https = (url: string | null | undefined) => url?.replace(/^http:\/\//i, "https://") ?? null;

/** 이름으로 묶는 키를 찾는다. 영어 이름을 모르는 한국어 이름은 사전에서 영어 쪽 키를 찾아본다 */
export function keyFor(title: string, titleEn?: string | null): string {
  if (titleEn && !hasHangul(titleEn)) {
    const key = normalizeTitle(titleEn);
    if (key) return key;
  }
  const norm = normalizeTitle(title);
  if (!hasHangul(title)) return norm;
  const find = getDb().prepare("SELECT title_norm FROM game_aliases WHERE alias_norm = ?");
  const clean = cleanKorean(title);
  const row = (find.get(norm) ?? (clean && find.get(normalizeTitle(clean)))) as { title_norm: string } | undefined;
  return row?.title_norm ?? norm;
}

/** 묶는 키가 바뀐 게임의 기록을 모두 새 키로 옮긴다. tx 안에서 호출할 것 */
function rekey(from: string, to: string) {
  if (from === to || !from || !to) return;
  const db = getDb();
  db.prepare("UPDATE games SET title_norm = ? WHERE title_norm = ?").run(to, from);
  db.prepare("UPDATE gamepass_catalog SET title_norm = ? WHERE title_norm = ?").run(to, from);
  db.prepare("UPDATE OR IGNORE user_favorites SET title_norm = ? WHERE title_norm = ?").run(to, from);
  db.prepare("DELETE FROM user_favorites WHERE title_norm = ?").run(from);
  // 어느 쪽에서든 숨겼으면 숨긴 채로 둔다
  db.prepare(
    `INSERT INTO game_sharing(user_id, title_norm, hidden) SELECT user_id, ?, hidden FROM game_sharing WHERE title_norm = ?
     ON CONFLICT(user_id, title_norm) DO UPDATE SET hidden = MAX(hidden, excluded.hidden)`,
  ).run(to, from);
  db.prepare("DELETE FROM game_sharing WHERE title_norm = ?").run(from);
  // 접속 시간은 양쪽에 다 있으면 합친다
  db.prepare(
    `INSERT INTO discord_playtime(user_id, title_norm, title, longest_ms, total_ms, last_played_at, hidden)
       SELECT user_id, ?, title, longest_ms, total_ms, last_played_at, hidden FROM discord_playtime WHERE title_norm = ?
     ON CONFLICT(user_id, title_norm) DO UPDATE SET longest_ms = MAX(longest_ms, excluded.longest_ms), total_ms = total_ms + excluded.total_ms,
       last_played_at = MAX(last_played_at, excluded.last_played_at), hidden = MAX(hidden, excluded.hidden)`,
  ).run(to, from);
  db.prepare("DELETE FROM discord_playtime WHERE title_norm = ?").run(from);
  db.prepare("UPDATE OR IGNORE discord_sessions SET title_norm = ? WHERE title_norm = ?").run(to, from);
  db.prepare("DELETE FROM discord_sessions WHERE title_norm = ?").run(from);
  // 사전: 옛 이름으로도 계속 검색되게 검색어를 합친다
  const old = db.prepare("SELECT search, image_url, adult FROM game_names WHERE title_norm = ?").get(from) as
    | { search: string; image_url: string | null; adult: number | null }
    | undefined;
  if (old) {
    db.prepare("INSERT OR IGNORE INTO game_names(title_norm, search) VALUES(?, '')").run(to);
    addSearch(to, old.search.split("\n"));
    db.prepare("UPDATE game_names SET image_url = COALESCE(image_url, ?), adult = COALESCE(adult, ?) WHERE title_norm = ?").run(old.image_url, old.adult, to);
    db.prepare("DELETE FROM game_names WHERE title_norm = ?").run(from);
  }
  db.prepare("UPDATE game_aliases SET title_norm = ? WHERE title_norm = ?").run(to, from);
}

function addSearch(key: string, names: (string | null | undefined)[]) {
  const db = getDb();
  const cur = (db.prepare("SELECT search FROM game_names WHERE title_norm = ?").get(key) as { search: string }).search;
  const all = new Set(cur.split("\n"));
  for (const n of names) if (n) all.add(squash(n));
  all.delete("");
  const next = [...all].join("\n");
  if (next !== cur) db.prepare("UPDATE game_names SET search = ? WHERE title_norm = ?").run(next, key);
}

export type GameNameInfo = {
  title: string;
  titleEn?: string | null;
  titleKo?: string | null;
  koRank?: number;
  /** 검색에만 쓰는 다른 이름 */
  alts?: (string | null)[];
  image?: string | null;
};

/** 이름 정보를 사전에 더하고, 묶는 키와 화면에 보여줄 이름을 돌려준다. tx 안에서 호출할 것 */
export function learnName(g: GameNameInfo): { key: string; title: string } {
  const db = getDb();
  const key = keyFor(g.title, g.titleEn);
  if (!key) return { key, title: g.title };
  const ko = cleanKorean(g.titleKo ?? g.title);
  const rank = g.koRank ?? KO_OFFICIAL;
  db.prepare("INSERT OR IGNORE INTO game_names(title_norm, search) VALUES(?, '')").run(key);
  const before = db.prepare("SELECT title_ko, ko_rank FROM game_names WHERE title_norm = ?").get(key) as {
    title_ko: string | null;
    ko_rank: number | null;
  };
  const useKo = ko && (before.title_ko === null || rank < (before.ko_rank ?? KO_WIKI));
  db.prepare(
    `UPDATE game_names SET title_en = COALESCE(title_en, ?), image_url = COALESCE(image_url, ?),
       title_ko = CASE WHEN ? THEN ? ELSE title_ko END, ko_rank = CASE WHEN ? THEN ? ELSE ko_rank END WHERE title_norm = ?`,
  ).run(g.titleEn ?? null, https(g.image), useKo ? 1 : 0, ko, useKo ? 1 : 0, rank, key);
  addSearch(key, [g.title, g.titleEn, g.titleKo, ko, ...(g.alts ?? [])]);

  // 한국어 이름 → 영어 키. 영어 이름을 몰라 한국어로 묶여 있던 게임도 이때 합친다
  if (g.titleEn && !hasHangul(g.titleEn)) {
    for (const alias of new Set([ko, g.titleKo, g.title].filter(hasHangul).map(normalizeTitle))) {
      if (alias.length < 2 || alias === key) continue;
      const added = db.prepare("INSERT OR IGNORE INTO game_aliases(alias_norm, title_norm) VALUES(?, ?)").run(alias, key);
      if (added.changes) rekey(alias, key);
    }
  }
  if (useKo) {
    for (const table of ["games", "gamepass_catalog", "discord_playtime", "discord_sessions"]) {
      db.prepare(`UPDATE ${table} SET title = ? WHERE title_norm = ?`).run(ko, key);
    }
  }
  return { key, title: (useKo ? ko : before.title_ko) ?? g.titleEn ?? g.title };
}

/** 화면에 보여줄 이름. 사전에 한국어 이름이 없으면 받은 이름 그대로 */
export function displayTitle(key: string, title: string): string {
  const r = getDb().prepare("SELECT title_ko FROM game_names WHERE title_norm = ?").get(key) as { title_ko: string | null } | undefined;
  return r?.title_ko ?? title;
}

/** normalizeTitle 규칙이나 사전 구조를 바꾸면 올릴 것. 서버가 켜질 때 기존 게임의 키를 한 번 다시 만든다 */
const NAMES_VERSION = "1";

export function migrateGameNames() {
  if (getMeta("game_names_version") === NAMES_VERSION) return;
  tx(() => {
    const db = getDb();
    for (const table of ["games", "discord_playtime", "discord_sessions"]) {
      // 지금 이름이 한국어로 바뀌어 있을 수 있어 처음 받은 이름으로 키를 만든다
      const source = table === "games" ? "COALESCE(source_title, title)" : "title";
      const rows = db.prepare(`SELECT DISTINCT title_norm, ${source} AS title FROM ${table}`).all() as { title_norm: string; title: string }[];
      for (const r of rows) {
        const key = keyFor(r.title);
        if (key && key !== r.title_norm && normalizeTitle(r.title) !== r.title_norm) rekey(r.title_norm, key);
      }
    }
    for (const r of db
      .prepare(
        // 예전 규칙으로 만든 Steam 그림 주소는 깨져 있을 수 있어 사전에 넣지 않는다
        `SELECT title_norm, COALESCE(source_title, title) AS title, MAX(CASE WHEN platform <> 'steam' THEN image_url END) AS image
         FROM games GROUP BY title_norm, 2`,
      )
      .all() as { title_norm: string; title: string; image: string | null }[]) {
      learnName({ title: r.title, image: r.image });
    }
    // http 그림은 https 사이트에서 막힐 수 있다
    db.prepare("UPDATE games SET image_url = 'https://' || substr(image_url, 8) WHERE image_url LIKE 'http://%'").run();
    // Game Pass 영어 이름을 바로 받아오게 한다
    setMeta("gamepass_updated_at", "0");
    setMeta("game_names_version", NAMES_VERSION);
  });
}
