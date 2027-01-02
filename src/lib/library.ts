import "server-only";
import { getDb, normalizeTitle, tx } from "./db";
import { hasHangul, learnName } from "./gameNames";
import { checkNewSteamApps, markAdult, updateGameNames } from "./gameLookup";
import { decrypt, encrypt } from "./crypto";
import { PlatformError, type FetchedGame, type Platform } from "./platforms/common";
import * as steam from "./platforms/steam";
import * as xbox from "./platforms/xbox";
import * as epic from "./platforms/epic";
import * as psn from "./platforms/psn";

type AccountRow = {
  id: number;
  user_id: number;
  platform: Platform;
  external_id: string | null;
  display_name: string | null;
  credentials_enc: string | null;
  last_synced_at: number | null;
  last_error: string | null;
};

/** 계정을 여러 개 연결할 수 있는 플랫폼. 나머지는 다시 연결하면 기존 계정을 덮어쓴다. */
export const MULTI_ACCOUNT_PLATFORMS: readonly Platform[] = ["steam"];

export function getAccount(userId: number, accountId: number): AccountRow | undefined {
  return getDb().prepare("SELECT * FROM accounts WHERE id = ? AND user_id = ?").get(accountId, userId) as
    | AccountRow
    | undefined;
}

function firstAccount(userId: number, platform: Platform): AccountRow | undefined {
  return getDb()
    .prepare("SELECT * FROM accounts WHERE user_id = ? AND platform = ? ORDER BY id LIMIT 1")
    .get(userId, platform) as AccountRow | undefined;
}

/** 플랫폼별 계정 연결 (자격증명 검증 후 저장) 후 바로 동기화 */
export async function linkAccount(userId: number, platform: Platform, input: Record<string, string>) {
  let res;
  switch (platform) {
    case "steam":
      res = await steam.link(input as { profile: string });
      break;
    case "xbox":
      res = await xbox.link(input as { apiKey: string });
      break;
    case "epic":
      res = await epic.link(input as { code: string });
      break;
    case "psn":
      res = await psn.link(input as { npsso: string });
      break;
    case "nintendo":
      res = { externalId: null, displayName: input.nickname?.trim() || "Nintendo", credentials: null };
      break;
  }

  const db = getDb();
  // 여러 계정 플랫폼: 같은 외부 ID면 갱신, 다르면 새 계정 추가 / 그 외: 기존 계정을 덮어씀
  const existing = MULTI_ACCOUNT_PLATFORMS.includes(platform)
    ? (db
        .prepare("SELECT * FROM accounts WHERE user_id = ? AND platform = ? AND external_id = ?")
        .get(userId, platform, res.externalId) as AccountRow | undefined)
    : firstAccount(userId, platform);
  // 진행 중인 동기화가 새 로그인 정보를 옛 것으로 덮어쓰지 않게 끝날 때까지 기다린다
  if (existing) await syncing.get(existing.id)?.catch(() => {});
  const creds = res.credentials ? encrypt(res.credentials) : null;

  let accountId: number;
  if (existing) {
    db.prepare(
      "UPDATE accounts SET external_id = ?, display_name = ?, credentials_enc = ?, last_error = NULL WHERE id = ?",
    ).run(res.externalId, res.displayName, creds, existing.id);
    accountId = existing.id;
  } else {
    const r = db
      .prepare(
        `INSERT INTO accounts(user_id, platform, external_id, display_name, credentials_enc)
         VALUES(?, ?, ?, ?, ?)`,
      )
      .run(userId, platform, res.externalId, res.displayName, creds);
    accountId = Number(r.lastInsertRowid);
  }

  if (platform !== "nintendo") return syncAccount(userId, accountId);
  return { count: countGames(accountId) };
}

export function unlinkAccount(userId: number, accountId: number) {
  tx(() => {
    const db = getDb();
    db.prepare("DELETE FROM games WHERE account_id = ? AND user_id = ?").run(accountId, userId);
    db.prepare("DELETE FROM accounts WHERE id = ? AND user_id = ?").run(accountId, userId);
  });
}

function countGames(accountId: number): number {
  return (getDb().prepare("SELECT COUNT(*) AS c FROM games WHERE account_id = ?").get(accountId) as { c: number }).c;
}

/** 진행 중인 동기화. 같은 계정을 동시에 돌리면 한 번만 쓸 수 있는 로그인 토큰이 꼬일 수 있어 하나로 합친다 */
const syncing = ((globalThis as { __syncing?: Map<number, Promise<{ count: number }>> }).__syncing ??= new Map());

/** 계정 하나 동기화. auto: 사용자가 누르지 않은 자동 동기화 */
export async function syncAccount(userId: number, accountId: number, auto = false): Promise<{ count: number }> {
  // 남의 계정 번호로 진행 중인 결과를 받아 가지 못하게 주인부터 확인한다
  const current = getAccount(userId, accountId) && syncing.get(accountId);
  if (current) return current;
  const run = runSync(userId, accountId, auto).finally(() => syncing.delete(accountId));
  syncing.set(accountId, run);
  return run;
}

async function runSync(userId: number, accountId: number, auto: boolean): Promise<{ count: number }> {
  const acc = getAccount(userId, accountId);
  if (!acc) throw new PlatformError("연결된 계정이 없습니다.");
  const platform = acc.platform;
  if (platform === "nintendo") return { count: countGames(accountId) };

  const db = getDb();
  try {
    let result;
    switch (platform) {
      case "steam":
        result = await steam.sync(acc.external_id!);
        break;
      case "xbox":
        result = await xbox.sync(decrypt(acc.credentials_enc));
        break;
      case "epic":
        result = await epic.sync(decrypt(acc.credentials_enc));
        break;
      case "psn":
        result = await psn.sync(decrypt(acc.credentials_enc));
        break;
    }
    // 새 로그인 토큰부터 저장한다 (뒤에서 실패해도 다음에 로그인할 수 있게)
    if (result.credentials) {
      db.prepare("UPDATE accounts SET credentials_enc = ? WHERE id = ?").run(encrypt(result.credentials), accountId);
    }
    // 일부만 받아온 것일 수 있다. 사용자가 누른 것이 아니면 게임이 크게 줄 때 기존 목록을 그대로 둔다
    if (auto && result.games.length < countSynced(accountId) / 2) {
      throw new PlatformError("자동 동기화에서 게임 목록을 다 받지 못해 기존 목록을 그대로 두었어요. 설정에서 직접 동기화해 주세요.");
    }
    if (platform === "steam") {
      // 확인하지 못해도 동기화는 계속하고, 뒤에서 다시 확인한다
      await checkNewSteamApps(result.games.map((g) => g.externalId)).catch((e) => console.error("Steam 게임 확인 실패:", (e as Error).message));
    }
    replaceGames(acc, result.games);
    db.prepare("UPDATE accounts SET last_synced_at = ?, last_error = NULL WHERE id = ?").run(Date.now(), accountId);
    // 새 게임의 한국어 이름과 그림은 뒤에서 찾아 채운다
    void updateGameNames();
    return { count: result.games.length };
  } catch (e) {
    const msg = e instanceof PlatformError ? e.message : `동기화 실패: ${(e as Error).message}`;
    db.prepare("UPDATE accounts SET last_error = ? WHERE id = ?").run(msg, accountId);
    throw new PlatformError(msg);
  }
}

function countSynced(accountId: number): number {
  return (getDb().prepare("SELECT COUNT(*) AS c FROM games WHERE account_id = ? AND manual = 0").get(accountId) as { c: number }).c;
}

/** 자동 동기화된 게임은 계정 단위로 통째로 교체 (수동 추가 항목은 유지) */
function replaceGames(acc: AccountRow, games: FetchedGame[]) {
  tx(() => {
    const db = getDb();
    db.prepare("DELETE FROM games WHERE account_id = ? AND manual = 0").run(acc.id);
    const ins = db.prepare(
      `INSERT INTO games(user_id, account_id, platform, external_id, title, title_norm, source_title, image_url, playtime_minutes, last_played_at, is_gamepass, is_psplus, manual)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(account_id, external_id) DO NOTHING`,
    );
    const steamApp = db.prepare("SELECT title_en, image_url FROM steam_apps WHERE appid = ?");
    const ownedAdult = db.prepare(
      "INSERT INTO steam_apps(appid, checked_at, owned_adult) VALUES(?, 0, ?) ON CONFLICT(appid) DO UPDATE SET owned_adult = MAX(COALESCE(owned_adult, 0), excluded.owned_adult)",
    );
    const keys = new Set<string>();
    for (const g of games) {
      if (!g.title) continue;
      if (acc.platform === "steam" && g.adult !== undefined) ownedAdult.run(g.externalId, Number(g.adult));
      const app = acc.platform === "steam" ? (steamApp.get(g.externalId) as { title_en: string | null; image_url: string | null } | undefined) : undefined;
      const titleEn = app?.title_en ?? g.titleEn;
      const imageUrl = (app?.image_url ?? g.imageUrl)?.replace(/^http:\/\//i, "https://") ?? null;
      // Steam 은 그림 주소를 확인하기 전이라 사전에는 넣지 않는다
      const name = learnName({ title: g.title, titleEn, image: acc.platform === "steam" ? app?.image_url : imageUrl });
      keys.add(name.key);
      ins.run(
        acc.user_id,
        acc.id,
        acc.platform,
        g.externalId,
        name.title,
        name.key,
        titleEn && !hasHangul(titleEn) ? titleEn : g.title,
        imageUrl,
        g.playtimeMinutes ?? null,
        g.lastPlayedAt ?? null,
        g.isGamepass ? 1 : 0,
        g.isPsPlus === undefined ? null : Number(g.isPsPlus),
      );
    }
    markAdult(keys);
  });
}

/** 수동 추가 (닌텐도 등 API가 없는 플랫폼). 여러 줄을 한 번에 넣을 수 있음 */
export function addManualGames(userId: number, platform: Platform, titles: string[], imageUrl?: string | null) {
  const db = getDb();
  let accountId = firstAccount(userId, platform)?.id;
  if (accountId === undefined) {
    const r = db.prepare("INSERT INTO accounts(user_id, platform) VALUES(?, ?)").run(userId, platform);
    accountId = Number(r.lastInsertRowid);
  }
  let added = 0;
  tx(() => {
    const ins = db.prepare(
      `INSERT INTO games(user_id, account_id, platform, external_id, title, title_norm, source_title, image_url, manual)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, 1) ON CONFLICT(account_id, external_id) DO NOTHING`,
    );
    for (const raw of titles) {
      const title = raw.trim();
      if (!title || title.length > 200) continue;
      const norm = normalizeTitle(title);
      if (!norm) continue;
      const name = learnName({ title });
      added += Number(ins.run(userId, accountId, platform, `manual:${norm}`, name.title, name.key, title, imageUrl || null).changes);
    }
  });
  if (added) void updateGameNames();
  return { added };
}

export function deleteManualGame(userId: number, gameId: number) {
  return getDb().prepare("DELETE FROM games WHERE id = ? AND user_id = ? AND manual = 1").run(gameId, userId).changes;
}
