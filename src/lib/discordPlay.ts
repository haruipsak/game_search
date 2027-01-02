import "server-only";
import { getDb, getMeta, newInviteCode, plain, tx } from "./db";
import { displayTitle, keyFor } from "./gameNames";
import { rankedUsers, sharedSql } from "./sharing";
import { HttpError } from "./auth";
import { hmac } from "./crypto";

/**
 * Discord 활동으로 재는 게임 접속 시간. 게임을 켜 둔 시간이라 플랫폼에서 가져온 플레이 시간과 합치지 않는다.
 * 봇(discordBot.ts)과 화면이 서로 다른 모듈 인스턴스일 수 있어서, 주고받는 값은 모두 DB 에 둔다.
 */

/** 이 시간 안에 다시 켜지면 이어서 한 것으로 본다 (NAS 업데이트, Discord 재시작으로 잠깐 끊기는 것 때문) */
export const GRACE_MS = 10 * 60_000;
const MIN_SESSION_MS = 60_000;
const CODE_TTL_MS = 10 * 60_000;

export type PlayingGame = { name: string; start?: number };
export type DiscordLink = { name: string | null; enabled: boolean };
export type PlayRecord = { title_norm: string; title: string; longest_ms: number; total_ms: number; last_played_at: number; hidden: number };

type Session = { user_id: number; title_norm: string; title: string; started_at: number; last_seen_at: number };

export function discordBotReady(): boolean {
  return !!process.env.DISCORD_BOT_TOKEN?.trim();
}

/** 봇을 Discord 서버에 초대하는 주소. 비밀 값은 들어 있지 않다. 봇이 한 번도 접속하지 못했으면 null */
export function botInviteUrl(): string | null {
  const appId = discordBotReady() && getMeta("discord_app_id");
  return appId ? `https://discord.com/oauth2/authorize?client_id=${appId}&scope=bot+applications.commands&permissions=0` : null;
}

// ───────── 계정 연결 ─────────

export function getDiscordLink(userId: number): DiscordLink | null {
  const r = getDb().prepare("SELECT discord_name, enabled FROM discord_links WHERE user_id = ? AND discord_id IS NOT NULL").get(userId) as
    | { discord_name: string | null; enabled: number }
    | undefined;
  return r ? { name: r.discord_name, enabled: !!r.enabled } : null;
}

/** Discord 에서 /같겜연결 에 넣을 코드. 해시만 저장한다 */
export function createLinkCode(userId: number): string {
  if (!discordBotReady()) throw new HttpError(400, "Discord 연결이 아직 준비되지 않았어요.");
  if (getDiscordLink(userId)) throw new HttpError(400, "이미 Discord 계정이 연결되어 있어요.");
  const code = newInviteCode();
  getDb()
    .prepare(
      `INSERT INTO discord_links(user_id, code_hash, code_expires_at) VALUES(?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash, code_expires_at = excluded.code_expires_at`,
    )
    .run(userId, hmac(`discord:${code}`), Date.now() + CODE_TTL_MS);
  return code;
}

/** 봇이 받은 코드로 계정을 연결하고, Discord 에 답할 문장을 돌려준다 */
export function linkByCode(discordId: string, discordName: string, rawCode: string): string {
  const db = getDb();
  const now = Date.now();
  const row = db
    .prepare(
      `SELECT l.user_id, u.username FROM discord_links l JOIN users u ON u.id = l.user_id
       WHERE l.code_hash = ? AND l.code_expires_at > ? AND l.discord_id IS NULL`,
    )
    .get(hmac(`discord:${rawCode.trim().toUpperCase()}`), now) as { user_id: number; username: string } | undefined;
  if (!row) return "코드가 틀렸거나 시간이 지났어요. 같겜 설정에서 코드를 새로 받아주세요.";
  if (db.prepare("SELECT 1 FROM discord_links WHERE discord_id = ?").get(discordId)) {
    return "이 Discord 계정은 이미 같겜에 연결되어 있어요. 같겜 설정에서 먼저 연결을 끊어주세요.";
  }
  db.prepare(
    `UPDATE discord_links SET discord_id = ?, discord_name = ?, enabled = 1, enabled_at = ?, code_hash = NULL, code_expires_at = NULL
     WHERE user_id = ?`,
  ).run(discordId, discordName.slice(0, 64), now, row.user_id);
  return `같겜 계정 @${row.username} 에 연결했어요. 지금부터 게임 접속 시간을 기록해요. 내 계정이 아니라면 바로 /같겜해제 를 입력해 주세요.`;
}

/** 연결을 끊고 기록도 모두 지운다 */
export function unlinkDiscord(userId: number) {
  tx(() => {
    for (const table of ["discord_sessions", "discord_playtime", "discord_links"]) {
      getDb().prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
    }
  });
}

/** Discord 쪽에서 연결 끊기 (남의 코드를 잘못 넣은 사람도 스스로 되돌릴 수 있게) */
export function unlinkByDiscordId(discordId: string): string {
  const row = getDb().prepare("SELECT user_id FROM discord_links WHERE discord_id = ?").get(discordId) as { user_id: number } | undefined;
  if (!row) return "연결된 같겜 계정이 없어요.";
  unlinkDiscord(row.user_id);
  return "연결을 끊고 접속 시간 기록을 모두 지웠어요.";
}

/** 기록 켜고 끄기. 꺼도 지금까지의 기록은 남는다 */
export function setTracking(userId: number, enabled: boolean) {
  tx(() => {
    const r = getDb()
      .prepare(
        `UPDATE discord_links SET enabled_at = CASE WHEN enabled = 0 AND ? = 1 THEN ? ELSE enabled_at END, enabled = ?
         WHERE user_id = ? AND discord_id IS NOT NULL`,
      )
      .run(Number(enabled), Date.now(), Number(enabled), userId);
    if (!r.changes) throw new HttpError(400, "연결된 Discord 계정이 없어요.");
    if (!enabled) sessionsOf(userId).forEach(closeSession);
  });
}

/** 게임이 아닌 프로그램 등을 기록에서 빼거나 다시 넣기. 빼 둔 동안은 새로 기록하지 않는다 */
export function setPlayHidden(userId: number, titleNorm: string, hidden: boolean) {
  tx(() => {
    if (hidden) {
      const open = sessionsOf(userId).find((s) => s.title_norm === titleNorm);
      // 1분이 안 된 접속도 뺄 수 있게 줄부터 만들어 둔다
      if (open) ensureRecord(open);
      if (open) closeSession(open);
    }
    const r = getDb()
      .prepare("UPDATE discord_playtime SET hidden = ? WHERE user_id = ? AND title_norm = ?")
      .run(Number(hidden), userId, titleNorm);
    if (!r.changes) throw new HttpError(404, "없는 기록이에요.");
  });
}

// ───────── 기록 (봇이 호출) ─────────

function sessionsOf(userId: number): Session[] {
  return getDb().prepare("SELECT * FROM discord_sessions WHERE user_id = ?").all(userId) as Session[];
}

function ensureRecord(s: Session) {
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO discord_playtime(user_id, title_norm, title, longest_ms, total_ms, last_played_at) VALUES(?, ?, ?, 0, 0, ?)`,
    )
    .run(s.user_id, s.title_norm, s.title, s.last_seen_at);
}

/** 진행 중인 접속을 끝내고 최장·누적 시간에 더한다. tx 안에서 호출할 것 */
function closeSession(s: Session) {
  const db = getDb();
  const ms = s.last_seen_at - s.started_at;
  if (ms >= MIN_SESSION_MS) {
    ensureRecord(s);
    db.prepare(
      `UPDATE discord_playtime SET title = ?, longest_ms = MAX(longest_ms, ?), total_ms = total_ms + ?, last_played_at = MAX(last_played_at, ?)
       WHERE user_id = ? AND title_norm = ?`,
    ).run(s.title, ms, ms, s.last_seen_at, s.user_id, s.title_norm);
  }
  db.prepare("DELETE FROM discord_sessions WHERE user_id = ? AND title_norm = ?").run(s.user_id, s.title_norm);
}

/**
 * 지금 켜져 있는 게임을 기록한다. 기록을 켠 사람이 아니면 아무것도 저장하지 않는다.
 * snapshot: 봇이 막 접속해서 받은 상태. 이때만 Discord 가 알려준 시작 시각을 써서, 봇이 꺼져 있던 동안을 이어 붙인다
 * (평소에는 게임이 시작 시각을 엉뚱하게 보내기도 해서 믿지 않는다)
 */
export function trackPlaying(discordId: string, games: PlayingGame[], snapshot = false, now = Date.now()) {
  if (games.length === 0) return;
  const db = getDb();
  const link = db.prepare("SELECT user_id, enabled_at FROM discord_links WHERE discord_id = ? AND enabled = 1").get(discordId) as
    | { user_id: number; enabled_at: number }
    | undefined;
  if (!link) return;
  tx(() => {
    const open = new Map(sessionsOf(link.user_id).map((s) => [s.title_norm, s]));
    const hidden = db.prepare("SELECT 1 FROM discord_playtime WHERE user_id = ? AND title_norm = ? AND hidden = 1");
    for (const g of games) {
      const name = g.name.trim().slice(0, 128);
      const norm = keyFor(name);
      const title = displayTitle(norm, name);
      if (!norm || hidden.get(link.user_id, norm)) continue;
      const start = snapshot && g.start && g.start > 0 && g.start <= now ? g.start : undefined;
      const s = open.get(norm);
      if (s && (now - s.last_seen_at <= GRACE_MS || (start !== undefined && start <= s.last_seen_at))) {
        db.prepare("UPDATE discord_sessions SET last_seen_at = MAX(last_seen_at, ?) WHERE user_id = ? AND title_norm = ?").run(now, link.user_id, norm);
        continue;
      }
      if (s) closeSession(s);
      // 기록을 켜기 전 시간은 세지 않는다
      const startedAt = start === undefined ? now : Math.max(start, link.enabled_at);
      db.prepare(
        "INSERT OR REPLACE INTO discord_sessions(user_id, title_norm, title, started_at, last_seen_at) VALUES(?, ?, ?, ?, ?)",
      ).run(link.user_id, norm, title, startedAt, now);
    }
  });
}

/** 기록을 켠 사람들의 Discord ID */
export function trackedDiscordIds(): string[] {
  return (getDb().prepare("SELECT discord_id FROM discord_links WHERE discord_id IS NOT NULL AND enabled = 1").all() as { discord_id: string }[]).map(
    (r) => r.discord_id,
  );
}

/** 꺼진 지 GRACE_MS 가 지난 접속을 끝낸다 */
export function closeStaleSessions(now = Date.now()) {
  const stale = getDb().prepare("SELECT * FROM discord_sessions WHERE last_seen_at < ?").all(now - GRACE_MS) as Session[];
  if (stale.length) tx(() => stale.forEach(closeSession));
}

// ───────── 조회 ─────────

/** 끝난 기록과 진행 중인 접속을 합친 것 */
const RECORDS = `
  SELECT user_id, title_norm, title, longest_ms, total_ms, last_played_at, hidden FROM discord_playtime
  UNION ALL
  SELECT user_id, title_norm, title, last_seen_at - started_at, last_seen_at - started_at, last_seen_at, 0 FROM discord_sessions
  WHERE last_seen_at - started_at >= ${MIN_SESSION_MS}`;

/** 그룹 사람들에게 숨긴 게임(sharing.ts)은 접속 시간도 보여주지 않는다 */
const SHARED = sharedSql("r.user_id", "r.title_norm");

/** 한 사람의 게임별 접속 기록, 최장 접속이 긴 순. 뺀 기록은 본인에게만 보여준다 */
export function getPlayRecords(userId: number, includeHidden: boolean): PlayRecord[] {
  return getDb()
    .prepare(
      `SELECT title_norm, MAX(title) AS title, MAX(longest_ms) AS longest_ms, SUM(total_ms) AS total_ms,
              MAX(last_played_at) AS last_played_at, MAX(hidden) AS hidden
       FROM (${RECORDS}) r WHERE user_id = ?${includeHidden ? "" : ` AND ${SHARED}`} GROUP BY title_norm
       HAVING MAX(hidden) <= ? ORDER BY hidden, longest_ms DESC, title`,
    )
    .all(userId, Number(includeHidden))
    .map(plain) as PlayRecord[];
}

/** 순위에 들어가는 사람별 최장 접속(분)과 그 게임. groupId 가 null 이면 전체 순위 */
export function getLongestSessions(groupId: number | null): { id: number; name: string; avatar: number | null; minutes: number; game: string }[] {
  const users = rankedUsers(groupId);
  return getDb()
    .prepare(
      // SQLite 는 MAX() 를 하나만 쓰면 나머지 컬럼(title)을 그 최댓값이 있는 줄에서 가져온다
      `SELECT u.id, u.display_name AS name, u.avatar_updated_at AS avatar, MAX(r.longest_ms) / 60000 AS minutes, r.title AS game
       FROM (${RECORDS}) r JOIN users u ON u.id = r.user_id AND u.id IN (${users.sql})
       WHERE r.hidden = 0 AND ${SHARED} GROUP BY u.id HAVING MAX(r.longest_ms) >= ${MIN_SESSION_MS}`,
    )
    .all(...users.args)
    .map(plain) as { id: number; name: string; avatar: number | null; minutes: number; game: string }[];
}
