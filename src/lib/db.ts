import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

let db: DatabaseSync | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  is_public INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  external_id TEXT,
  display_name TEXT,
  credentials_enc TEXT,
  last_synced_at INTEGER,
  last_error TEXT,
  PRIMARY KEY (user_id, platform)
);

CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  title_norm TEXT NOT NULL,
  image_url TEXT,
  playtime_minutes INTEGER,
  last_played_at INTEGER,
  is_gamepass INTEGER NOT NULL DEFAULT 0,
  manual INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id, platform, external_id)
);
CREATE INDEX IF NOT EXISTS games_title_norm ON games(title_norm);
CREATE INDEX IF NOT EXISTS games_user ON games(user_id, platform);

CREATE TABLE IF NOT EXISTS gamepass_catalog (
  product_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  title_norm TEXT NOT NULL,
  image_url TEXT,
  on_pc INTEGER NOT NULL DEFAULT 0,
  on_console INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
`;

export function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new DatabaseSync(path.join(DATA_DIR, "game-search.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

export function tx<T>(fn: () => T): T {
  const d = getDb();
  d.exec("BEGIN");
  try {
    const r = fn();
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

export function getMeta(key: string): string | null {
  const row = getDb().prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setMeta(key: string, value: string) {
  getDb()
    .prepare("INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, value);
}

/** 플랫폼 간 같은 게임을 매칭하기 위한 제목 정규화 */
export function normalizeTitle(title: string): string {
  return title
    .replace(/[™®©℠]/g, "") // NFKC 이전에 제거 (™ → "TM" 변환 방지)
    .normalize("NFKC")
    .toLowerCase()
    // 플랫폼 표기 제거: "for Windows 10", "Windows용", "+ Launcher", "(PS4 & PS5)", "Standard Edition" 등
    .replace(/(windows|pc)\s*용/g, " ")
    .replace(/\bfor\s+(windows(\s*10)?|pc)\b|\+\s*launcher\b|\bstandard\s+edition\b/g, " ")
    .replace(/\b(pc|ps4|ps5|windows|xbox series x\|s|xbox series x|xbox one)\b/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();
}

/**
 * node:sqlite 는 null-prototype 객체를 반환하는데, 클라이언트 컴포넌트로 넘길 수 없다.
 * 화면으로 넘어가는 조회 결과는 이걸로 일반 객체로 변환한다.
 */
export function plain<T extends object>(r: T): T {
  return { ...r };
}
