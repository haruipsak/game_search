import "server-only";
import { getDb, getMeta, setMeta } from "./db";
import { syncAccount } from "./library";

/**
 * 영어 이름을 받기 전에 동기화한 계정을 한 번씩 자동으로 다시 동기화한다.
 * 성공하거나 사용자가 직접 동기화하면 끝이고, 실패하면 한 시간 간격으로 몇 번만 더 해본다.
 * Steam 은 gameLookup.ts 가 이름을 채우므로 필요 없다
 */
const START_DELAY_MS = 30_000;
const GAP_MS = 5_000;
const RETRY_MS = 3600_000;
const MAX_TRIES = 3;
const DUE = `SELECT id, user_id, platform FROM accounts
  WHERE platform IN ('xbox', 'epic', 'psn') AND credentials_enc IS NOT NULL AND COALESCE(last_synced_at, 0) < ? AND auto_sync_tries < ${MAX_TRIES}`;

/** 이 기능이 처음 켜진 시각. 이보다 전에 동기화한 계정만 대상이다 */
function since(): number {
  const saved = getMeta("auto_sync_since");
  if (saved) return Number(saved);
  const now = Date.now();
  setMeta("auto_sync_since", String(now));
  return now;
}

async function run() {
  const db = getDb();
  const start = since();
  for (const { id } of db.prepare(DUE).all(start) as { id: number }[]) {
    // 기다리는 사이에 직접 동기화했거나 연결을 끊었을 수 있어 다시 확인한다
    const a = db.prepare(`${DUE} AND id = ?`).get(start, id) as { user_id: number; platform: string } | undefined;
    if (!a) continue;
    db.prepare("UPDATE accounts SET auto_sync_tries = auto_sync_tries + 1 WHERE id = ?").run(id);
    try {
      const { count } = await syncAccount(a.user_id, id, true);
      console.log(`자동 동기화: ${a.platform} 계정 ${id}, 게임 ${count}개`);
    } catch (e) {
      console.error(`자동 동기화 실패: ${a.platform} 계정 ${id}:`, e instanceof Error ? e.message.slice(0, 200) : e);
    }
    await new Promise((r) => setTimeout(r, GAP_MS));
  }
  if (db.prepare(DUE).get(start)) setTimeout(tick, RETRY_MS).unref();
}

function tick() {
  run().catch((e) => console.error("자동 동기화 오류:", e instanceof Error ? e.message : e));
}

export function startAutoSync() {
  const g = globalThis as { __autoSync?: boolean };
  if (g.__autoSync) return;
  g.__autoSync = true;
  since();
  setTimeout(tick, START_DELAY_MS).unref();
}
