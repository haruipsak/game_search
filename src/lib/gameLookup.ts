import "server-only";
import { getDb, normalizeTitle, tx } from "./db";
import { KO_OFFICIAL, KO_WIKI, learnName } from "./gameNames";
import { chunk, fetchJson } from "./platforms/common";
import { refreshGamePassCatalog } from "./platforms/gamepass";
import { isAdult } from "./platforms/steam";

/**
 * 공개된 곳(Steam 상점, 위키데이터)에서 게임의 한국어 이름과 그림을 찾아 사전을 채운다.
 * 보내는 것은 Steam 게임 번호와 게임 이름뿐이고, 누가 가진 게임인지는 보내지 않는다.
 */
const STORE_ITEMS = "https://api.steampowered.com/IStoreBrowseService/GetItems/v1/";
const STORE_SEARCH = "https://store.steampowered.com/api/storesearch/";
const STORE_IMAGES = "https://shared.akamai.steamstatic.com/store_item_assets/";
const WIKIDATA = "https://query.wikidata.org/sparql";
const RECHECK_MS = 30 * 86400_000;
/** 그림이 없는 게임을 한 번에 찾아보는 수와 간격 (Steam 상점의 요청 제한 때문에 천천히) */
const IMAGE_BATCH = 100;
const IMAGE_GAP_MS = 1500;

type StoreItem = { id: number; success: number; name?: string; content_descriptorids?: number[]; assets?: { asset_url_format?: string; header?: string } };

async function storeItems(ids: string[], language: string, country: string): Promise<Map<string, StoreItem>> {
  const input = {
    ids: ids.map((id) => ({ appid: Number(id) })),
    context: { language, country_code: country },
    data_request: { include_assets: true },
  };
  const r = await fetchJson<{ response: { store_items?: StoreItem[] } }>(
    `${STORE_ITEMS}?input_json=${encodeURIComponent(JSON.stringify(input))}`,
    {},
    "Steam 상점",
  );
  return new Map((r.response.store_items ?? []).filter((i) => i.success === 1).map((i) => [String(i.id), i]));
}

function headerImage(i: StoreItem | undefined): string | null {
  const a = i?.assets;
  return a?.asset_url_format && a.header ? STORE_IMAGES + a.asset_url_format.replace("${FILENAME}", a.header) : null;
}

/** 아직 모르거나 오래된 Steam 게임의 영어·한국어 이름과 그림 */
async function updateSteamApps() {
  const db = getDb();
  const ids = (
    db
      .prepare(
        `SELECT DISTINCT g.external_id AS id FROM games g LEFT JOIN steam_apps s ON s.appid = g.external_id
         WHERE g.platform = 'steam' AND g.manual = 0 AND COALESCE(s.checked_at, 0) < ?`,
      )
      .all(Date.now() - RECHECK_MS) as { id: string }[]
  ).map((r) => r.id);
  for (const part of chunk(ids, 100)) await saveSteamApps(part);
}

/** 처음 보는 Steam 게임을 저장하기 전에 미리 확인한다. 성인 게임이 잠깐이라도 남에게 보이지 않게 */
export async function checkNewSteamApps(ids: string[]) {
  const known = getDb().prepare("SELECT 1 FROM steam_apps WHERE appid = ? AND checked_at > 0");
  for (const part of chunk(ids.filter((id) => !known.get(id)), 100)) await saveSteamApps(part);
}

/**
 * Steam 게임이 성인용인지 사전(game_names.adult)에 적는다. 같은 이름의 게임이 여러 개면 하나라도 성인용이면 성인용.
 * 상점에서 완전히 지워져 알 수 없는 게임은 2 로 적어 숨긴다. Xbox·Epic·PlayStation 에도 있는 게임은 성인용일 리가 없어 숨기지 않는다
 */
export function markAdult(titleNorms: Iterable<string>) {
  const db = getDb();
  const find = db.prepare(
    `SELECT MAX(s.adult = 1 OR s.owned_adult = 1) AS adult, MAX(s.adult = 0 OR s.owned_adult = 0) AS safe, MIN(COALESCE(s.checked_at, 0)) AS checked,
            EXISTS (SELECT 1 FROM games o WHERE o.title_norm = ? AND o.platform IN ('xbox', 'epic', 'psn')) AS elsewhere
     FROM games g LEFT JOIN steam_apps s ON s.appid = g.external_id WHERE g.title_norm = ? AND g.platform = 'steam' AND g.manual = 0`,
  );
  const set = db.prepare("UPDATE game_names SET adult = ? WHERE title_norm = ?");
  for (const key of new Set(titleNorms)) {
    const r = find.get(key, key) as { adult: number | null; safe: number | null; checked: number | null; elsewhere: number };
    if (r.checked === null) continue; // Steam 게임이 아님
    if (r.adult) set.run(1, key);
    else if (r.safe) set.run(0, key);
    else if (r.elsewhere) db.prepare("UPDATE game_names SET adult = NULL WHERE title_norm = ? AND adult = 2").run(key);
    else if (r.checked > 0) set.run(2, key);
  }
}

async function saveSteamApps(ids: string[]) {
  // 한국에서 팔지 않는 게임(성인 게임 등)은 한국 상점에서 정보를 주지 않아 영어 정보는 미국 상점에서 받는다
  const [ko, en] = await Promise.all([storeItems(ids, "koreana", "KR"), storeItems(ids, "english", "US")]);
  tx(() => {
    const db = getDb();
    for (const id of ids) {
      const titleEn = en.get(id)?.name || null;
      const titleKo = ko.get(id)?.name || null;
      const image = headerImage(ko.get(id)) ?? headerImage(en.get(id));
      const found = [ko.get(id), en.get(id)].filter((i) => i !== undefined);
      const adult = found.length ? Number(found.some((i) => isAdult(i.content_descriptorids))) : null;
      db.prepare(
        `INSERT INTO steam_apps(appid, title_en, title_ko, image_url, adult, checked_at) VALUES(?, ?, ?, ?, ?, ?)
         ON CONFLICT(appid) DO UPDATE SET title_en = COALESCE(excluded.title_en, title_en), title_ko = COALESCE(excluded.title_ko, title_ko),
           image_url = COALESCE(excluded.image_url, image_url), adult = COALESCE(excluded.adult, adult), checked_at = excluded.checked_at`,
      ).run(id, titleEn, titleKo, image, adult, Date.now());
      // 상점에서 내려간 게임은 이름이 오지 않는다. 그러면 라이브러리에서 받은 이름을 그대로 쓴다
      if (titleEn) {
        const { key, title } = learnName({ title: titleEn, titleEn, titleKo, koRank: KO_OFFICIAL, image });
        if (key) {
          db.prepare("UPDATE game_names SET adult = ? WHERE title_norm = ?").run(adult, key);
          // 묶는 키가 바뀌어도 직접 숨긴 것은 그대로 따라간다
          db.prepare(
            `INSERT INTO game_sharing(user_id, title_norm, hidden)
               SELECT s.user_id, ?, MAX(s.hidden) FROM game_sharing s JOIN games g ON g.user_id = s.user_id AND g.title_norm = s.title_norm
               WHERE g.platform = 'steam' AND g.manual = 0 AND g.external_id = ? AND g.title_norm <> ? GROUP BY s.user_id
             ON CONFLICT(user_id, title_norm) DO UPDATE SET hidden = MAX(hidden, excluded.hidden)`,
          ).run(key, id, key);
          // 가로형이고 주소를 확인한 Steam 그림을 다른 플랫폼 그림보다 우선한다
          if (image) db.prepare("UPDATE game_names SET image_url = ? WHERE title_norm = ?").run(image, key);
          db.prepare("UPDATE games SET title_norm = ?, title = ?, source_title = ? WHERE platform = 'steam' AND manual = 0 AND external_id = ?").run(key, title, titleEn, id);
        }
      }
      if (image) db.prepare("UPDATE games SET image_url = ? WHERE platform = 'steam' AND manual = 0 AND external_id = ?").run(image, id);
      const keys = db.prepare("SELECT DISTINCT title_norm FROM games WHERE platform = 'steam' AND manual = 0 AND external_id = ?").all(id) as { title_norm: string }[];
      markAdult(keys.map((k) => k.title_norm));
    }
  });
}

/** Steam 상점에는 한국어 이름이 없는 게임이 많아서, 위키데이터에서 Steam 번호로 찾는다 */
async function updateWikidata() {
  const db = getDb();
  const rows = db.prepare("SELECT appid, title_en FROM steam_apps WHERE title_en IS NOT NULL AND COALESCE(wiki_checked_at, 0) < ?").all(Date.now() - RECHECK_MS) as {
    appid: string;
    title_en: string;
  }[];
  for (const part of chunk(rows.filter((r) => /^\d+$/.test(r.appid)), 150)) {
    const query = `SELECT ?id ?ko ?alt WHERE { VALUES ?id { ${part.map((r) => `"${r.appid}"`).join(" ")} } ?i wdt:P1733 ?id.
      OPTIONAL { ?i rdfs:label ?ko FILTER(lang(?ko) = "ko") } OPTIONAL { ?i skos:altLabel ?alt FILTER(lang(?alt) = "ko") } }`;
    const r = await fetchJson<{ results: { bindings: { id: { value: string }; ko?: { value: string }; alt?: { value: string } }[] } }>(
      WIKIDATA,
      {
        method: "POST",
        headers: { Accept: "application/sparql-results+json", "User-Agent": "GameNameLookup/1.0" },
        body: new URLSearchParams({ query }),
      },
      "위키데이터",
    );
    const found = new Map<string, { ko: string | null; alts: string[] }>();
    for (const b of r.results.bindings) {
      const f = found.get(b.id.value) ?? { ko: null, alts: [] };
      f.ko ??= b.ko?.value ?? null;
      if (b.alt) f.alts.push(b.alt.value);
      found.set(b.id.value, f);
    }
    tx(() => {
      for (const { appid, title_en } of part) {
        const f = found.get(appid);
        if (f) learnName({ title: title_en, titleEn: title_en, titleKo: f.ko, koRank: KO_WIKI, alts: f.alts });
        db.prepare("UPDATE steam_apps SET wiki_checked_at = ? WHERE appid = ?").run(Date.now(), appid);
      }
    });
  }
}

/** 어느 플랫폼에서도 그림을 못 받은 게임은 Steam 상점에서 이름이 똑같은 게임을 찾아 그림을 가져온다 */
async function fillImages() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT n.title_norm, COALESCE(n.title_en, MIN(COALESCE(g.source_title, g.title))) AS title FROM game_names n JOIN games g ON g.title_norm = n.title_norm
       WHERE n.image_url IS NULL AND COALESCE(n.image_checked_at, 0) < ?
       GROUP BY n.title_norm HAVING MAX(g.image_url) IS NULL LIMIT ${IMAGE_BATCH}`,
    )
    .all(Date.now() - RECHECK_MS) as { title_norm: string; title: string }[];
  for (const { title_norm, title } of rows) {
    const language = /[가-힣]/.test(title) ? "koreana" : "english";
    const r = await fetchJson<{ items?: { type: string; name: string; id: number }[] }>(
      `${STORE_SEARCH}?term=${encodeURIComponent(title)}&l=${language}&cc=KR`,
      {},
      "Steam 상점",
    );
    const hit = (r.items ?? []).find((i) => i.type === "app" && normalizeTitle(i.name) === normalizeTitle(title));
    if (hit) {
      await saveSteamApps([String(hit.id)]);
      const app = db.prepare("SELECT image_url FROM steam_apps WHERE appid = ?").get(String(hit.id)) as { image_url: string | null } | undefined;
      db.prepare("UPDATE game_names SET image_url = COALESCE(image_url, ?) WHERE title_norm = ?").run(app?.image_url ?? null, title_norm);
    }
    db.prepare("UPDATE game_names SET image_checked_at = ? WHERE title_norm = ?").run(Date.now(), title_norm);
    await new Promise((r) => setTimeout(r, IMAGE_GAP_MS));
  }
}

let running: Promise<void> | null = null;
let again = false;
/** 연속으로 실패한 횟수. 잠깐 안 된 것은 10분 뒤 다시 하고, 계속 안 되면 다음 정기 실행을 기다린다 */
let failures = 0;
const RETRY_MS = 10 * 60_000;
const MAX_RETRIES = 6;

/** 사전 채우기. 한 곳이 실패해도 나머지는 계속하고, 실패한 것은 다음에 다시 한다 */
export function updateGameNames(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  let failed = false;
  running = (async () => {
    do {
      again = false;
      for (const step of [refreshGamePassCatalog, updateSteamApps, updateWikidata, fillImages, updateWikidata]) {
        try {
          await step();
        } catch (e) {
          failed = true;
          console.error("게임 이름 찾기 실패:", e instanceof Error ? e.message.slice(0, 200) : e);
        }
      }
    } while (again);
  })().finally(() => {
    running = null;
    failures = failed ? failures + 1 : 0;
    if (failed && failures <= MAX_RETRIES) setTimeout(updateGameNames, RETRY_MS).unref();
  });
  return running;
}

/** 서버가 켜진 직후와 그 뒤 12시간마다 */
export function startGameNameUpdates() {
  const g = globalThis as { __gameNames?: boolean };
  if (g.__gameNames) return;
  g.__gameNames = true;
  setTimeout(updateGameNames, 3000).unref();
  setInterval(updateGameNames, 12 * 3600_000).unref();
}
