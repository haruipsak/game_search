import "server-only";
import { getDb, normalizeTitle, tx } from "./db";
import { decrypt, encrypt } from "./crypto";
import { PlatformError, type FetchedGame, type Platform } from "./platforms/common";
import * as steam from "./platforms/steam";
import * as xbox from "./platforms/xbox";
import * as epic from "./platforms/epic";
import * as psn from "./platforms/psn";

type AccountRow = {
  user_id: number;
  platform: Platform;
  external_id: string | null;
  display_name: string | null;
  credentials_enc: string | null;
  last_synced_at: number | null;
  last_error: string | null;
};

export function getAccount(userId: number, platform: Platform): AccountRow | undefined {
  return getDb().prepare("SELECT * FROM accounts WHERE user_id = ? AND platform = ?").get(userId, platform) as
    | AccountRow
    | undefined;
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
  getDb()
    .prepare(
      `INSERT INTO accounts(user_id, platform, external_id, display_name, credentials_enc, last_error)
       VALUES(?, ?, ?, ?, ?, NULL)
       ON CONFLICT(user_id, platform) DO UPDATE SET external_id = excluded.external_id,
         display_name = excluded.display_name, credentials_enc = excluded.credentials_enc, last_error = NULL`,
    )
    .run(userId, platform, res.externalId, res.displayName, res.credentials ? encrypt(res.credentials) : null);

  if (platform !== "nintendo") return syncAccount(userId, platform);
  return { count: countGames(userId, platform) };
}

export function unlinkAccount(userId: number, platform: Platform) {
  tx(() => {
    const db = getDb();
    db.prepare("DELETE FROM accounts WHERE user_id = ? AND platform = ?").run(userId, platform);
    db.prepare("DELETE FROM games WHERE user_id = ? AND platform = ?").run(userId, platform);
  });
}

function countGames(userId: number, platform: Platform): number {
  return (
    getDb().prepare("SELECT COUNT(*) AS c FROM games WHERE user_id = ? AND platform = ?").get(userId, platform) as {
      c: number;
    }
  ).c;
}

export async function syncAccount(userId: number, platform: Platform): Promise<{ count: number }> {
  const acc = getAccount(userId, platform);
  if (!acc) throw new PlatformError("연결된 계정이 없습니다.");
  if (platform === "nintendo") return { count: countGames(userId, platform) };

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
    replaceGames(userId, platform, result.games);
    db.prepare("UPDATE accounts SET last_synced_at = ?, last_error = NULL WHERE user_id = ? AND platform = ?").run(
      Date.now(),
      userId,
      platform,
    );
    if (result.credentials) {
      db.prepare("UPDATE accounts SET credentials_enc = ? WHERE user_id = ? AND platform = ?").run(
        encrypt(result.credentials),
        userId,
        platform,
      );
    }
    return { count: result.games.length };
  } catch (e) {
    const msg = e instanceof PlatformError ? e.message : `동기화 실패: ${(e as Error).message}`;
    db.prepare("UPDATE accounts SET last_error = ? WHERE user_id = ? AND platform = ?").run(msg, userId, platform);
    throw new PlatformError(msg);
  }
}

/** 자동 동기화된 게임은 통째로 교체 (수동 추가 항목은 유지) */
function replaceGames(userId: number, platform: Platform, games: FetchedGame[]) {
  tx(() => {
    const db = getDb();
    db.prepare("DELETE FROM games WHERE user_id = ? AND platform = ? AND manual = 0").run(userId, platform);
    const ins = db.prepare(
      `INSERT INTO games(user_id, platform, external_id, title, title_norm, image_url, playtime_minutes, last_played_at, is_gamepass, manual)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(user_id, platform, external_id) DO NOTHING`,
    );
    for (const g of games) {
      if (!g.title) continue;
      ins.run(
        userId,
        platform,
        g.externalId,
        g.title,
        normalizeTitle(g.title),
        g.imageUrl ?? null,
        g.playtimeMinutes ?? null,
        g.lastPlayedAt ?? null,
        g.isGamepass ? 1 : 0,
      );
    }
  });
}

/** 수동 추가 (닌텐도 등 API가 없는 플랫폼). 여러 줄을 한 번에 넣을 수 있음 */
export function addManualGames(userId: number, platform: Platform, titles: string[], imageUrl?: string | null) {
  const db = getDb();
  if (!getAccount(userId, platform)) {
    db.prepare("INSERT OR IGNORE INTO accounts(user_id, platform, display_name) VALUES(?, ?, ?)").run(userId, platform, null);
  }
  let added = 0;
  tx(() => {
    const ins = db.prepare(
      `INSERT INTO games(user_id, platform, external_id, title, title_norm, image_url, manual)
       VALUES(?, ?, ?, ?, ?, ?, 1) ON CONFLICT(user_id, platform, external_id) DO NOTHING`,
    );
    for (const raw of titles) {
      const title = raw.trim();
      if (!title || title.length > 200) continue;
      const norm = normalizeTitle(title);
      if (!norm) continue;
      added += Number(ins.run(userId, platform, `manual:${norm}`, title, norm, imageUrl || null).changes);
    }
  });
  return { added };
}

export function deleteManualGame(userId: number, gameId: number) {
  return getDb().prepare("DELETE FROM games WHERE id = ? AND user_id = ? AND manual = 1").run(gameId, userId).changes;
}
