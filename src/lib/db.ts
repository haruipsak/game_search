import "server-only";
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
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

-- 이메일 인증번호 (purpose: verify = 이메일 등록, reset = 비밀번호 찾기). 번호는 해시만 저장
CREATE TABLE IF NOT EXISTS email_codes (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  sent_count INTEGER NOT NULL,
  last_sent_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, purpose)
);

-- 한 사용자가 같은 플랫폼 계정을 여러 개 연결할 수 있음 (예: 스팀 본계정 + 부계정)
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  external_id TEXT,
  display_name TEXT,
  credentials_enc TEXT,
  last_synced_at INTEGER,
  last_error TEXT,
  UNIQUE (user_id, platform, external_id)
);
CREATE INDEX IF NOT EXISTS accounts_user ON accounts(user_id, platform);

CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  title_norm TEXT NOT NULL,
  image_url TEXT,
  playtime_minutes INTEGER,
  last_played_at INTEGER,
  is_gamepass INTEGER NOT NULL DEFAULT 0,
  manual INTEGER NOT NULL DEFAULT 0,
  UNIQUE (account_id, external_id)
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

-- 초대코드 그룹: 같은 그룹에 속한 사람끼리만 라이브러리가 보인다. 한 사람이 여러 그룹에 속할 수 있음
CREATE TABLE IF NOT EXISTS share_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id INTEGER NOT NULL REFERENCES share_groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS group_members_user ON group_members(user_id);

-- 그룹에서 내보낸 사람. 같은 초대코드로 다시 들어오지 못하게 막는다 (그룹을 만든 사람이 해제 가능)
CREATE TABLE IF NOT EXISTS group_bans (
  group_id INTEGER NOT NULL REFERENCES share_groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  banned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  banned_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
);

-- 프로필의 '자주 하는 게임'. 여러 플랫폼에 있는 같은 게임을 하나로 보려고 title_norm 으로 저장
CREATE TABLE IF NOT EXISTS user_favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_norm TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (user_id, title_norm)
);

-- 개발자(사이트 관리자)에게 보낸 의견. 탈퇴하면 같이 지워진다
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS feedback_user ON feedback(user_id, created_at);

-- Discord 계정 연결. discord_id 가 NULL 이면 연결 코드만 받은 상태 (코드는 해시만 저장)
CREATE TABLE IF NOT EXISTS discord_links (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  discord_id TEXT UNIQUE,
  discord_name TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  enabled_at INTEGER,
  code_hash TEXT,
  code_expires_at INTEGER
);

-- Discord 활동으로 잰 게임별 접속 시간 (끝난 접속만). hidden = 본인이 기록에서 뺀 것
CREATE TABLE IF NOT EXISTS discord_playtime (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_norm TEXT NOT NULL,
  title TEXT NOT NULL,
  longest_ms INTEGER NOT NULL,
  total_ms INTEGER NOT NULL,
  last_played_at INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, title_norm)
);

-- 진행 중인 접속. 끝나면 discord_playtime 에 더하고 지우므로 시작·종료 시각은 남지 않는다
CREATE TABLE IF NOT EXISTS discord_sessions (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_norm TEXT NOT NULL,
  title TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, title_norm)
);

-- 게임 이름 사전 (gameNames.ts). title_norm 은 영어 이름으로 만든 키, search 는 검색용 이름들을 줄바꿈으로 이은 것
CREATE TABLE IF NOT EXISTS game_names (
  title_norm TEXT PRIMARY KEY,
  title_en TEXT,
  title_ko TEXT,
  ko_rank INTEGER,
  image_url TEXT,
  search TEXT NOT NULL,
  image_checked_at INTEGER
);

-- 그룹 사람들에게 숨길지 게임마다 직접 고른 것 (sharing.ts)
CREATE TABLE IF NOT EXISTS game_sharing (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_norm TEXT NOT NULL,
  hidden INTEGER NOT NULL,
  PRIMARY KEY (user_id, title_norm)
);

-- 한국어 이름 → 영어 이름 키
CREATE TABLE IF NOT EXISTS game_aliases (
  alias_norm TEXT PRIMARY KEY,
  title_norm TEXT NOT NULL
);

-- Steam 상점에서 받은 이름과 그림
CREATE TABLE IF NOT EXISTS steam_apps (
  appid TEXT PRIMARY KEY,
  title_en TEXT,
  title_ko TEXT,
  image_url TEXT,
  checked_at INTEGER NOT NULL,
  wiki_checked_at INTEGER
);
`;

/** 기존 DB 에 나중에 추가된 컬럼 (테이블 → 컬럼 → 타입) */
const ADDED_COLUMNS: Record<string, Record<string, string>> = {
  users: {
    bio: "TEXT",
    gamer_tags: "TEXT", // JSON: { steam, xbox, psn, nintendo, discord }
    avatar: "BLOB",
    avatar_type: "TEXT",
    avatar_updated_at: "INTEGER",
    email: "TEXT", // 비밀번호 찾기용. 인증을 마친 주소만 소문자로 저장
    show_adult: "INTEGER NOT NULL DEFAULT 0", // 성인 게임을 그룹 사람들에게 보여줄지
    site_ranking: "INTEGER NOT NULL DEFAULT 0", // 홈의 전체 순위에 참여할지 (다른 그룹 사람에게도 표시 이름이 보이므로 직접 켠 사람만)
  },
  games: {
    // PS Plus 구독으로 받은 게임인지 (PlayStation 만). NULL = 모름 (이 컬럼이 생긴 뒤 아직 동기화하지 않음)
    is_psplus: "INTEGER",
    source_title: "TEXT", // title_norm 을 만든 이름 (영어 이름을 알면 영어). title 은 화면에 보여줄 이름
  },
  game_names: {
    adult: "INTEGER", // 1 = Steam 이 성인용(성적인 내용)으로 분류, 0 = 아님, 2 = Steam 에서 지워져 확인할 수 없음, NULL = 아직 모름
  },
  steam_apps: {
    adult: "INTEGER", // 상점 정보로 본 성인용 여부. NULL = 상점에 정보가 없음
    owned_adult: "INTEGER", // 보유 게임 목록의 내용 표시로 본 성인용 여부 (상점에서 지워진 게임도 알 수 있다). NULL = 표시가 없음
  },
  accounts: {
    // 영어 이름을 받기 위한 자동 동기화를 시도한 횟수 (autoSync.ts)
    auto_sync_tries: "INTEGER NOT NULL DEFAULT 0",
  },
  share_groups: {
    discord_invite: "TEXT", // 그룹의 Discord 서버 초대 링크 (https://discord.gg/xxxx)
  },
  group_members: {
    // 예전 개별 권한 (is_manager 로 합쳐짐, 옛 DB 이관용으로만 남김)
    can_manage_discord: "INTEGER NOT NULL DEFAULT 0",
    can_kick: "INTEGER NOT NULL DEFAULT 0",
    // 그룹을 만든 사람이 준 관리자 권한: 그룹 이름·Discord 링크 변경, 멤버 내보내기
    is_manager: "INTEGER NOT NULL DEFAULT 0",
  },
};

/** 컬럼을 새로 추가한 직후 한 번 실행할 SQL (데이터 이관, 인덱스) */
const ON_COLUMN_ADDED: Record<string, string> = {
  "game_names.adult": "UPDATE steam_apps SET checked_at = 0", // 이미 확인한 게임도 성인용인지 다시 묻는다
  "steam_apps.adult": "UPDATE steam_apps SET checked_at = 0", // 상점에서 지워진 게임을 가려내려고 다시 묻는다
  "group_members.is_manager": "UPDATE group_members SET is_manager = 1 WHERE can_manage_discord = 1 OR can_kick = 1",
  "users.email": "CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email)",
};

function addMissingColumns(d: DatabaseSync) {
  for (const [table, cols] of Object.entries(ADDED_COLUMNS)) {
    const have = new Set((d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));
    for (const [name, type] of Object.entries(cols)) {
      if (have.has(name)) continue;
      d.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
      const after = ON_COLUMN_ADDED[`${table}.${name}`];
      if (after) d.exec(after);
    }
  }
}

export function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new DatabaseSync(path.join(DATA_DIR, "game-search.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  migrateMultiAccount(db);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  addMissingColumns(db);
  initDefaultGroup(db);
  return db;
}

/**
 * 그룹 기능 도입 전부터 있던 회원들을 기본 그룹 하나로 묶는다 (한 번만 실행).
 * 기존 INVITE_CODE 가 있으면 그 값을 기본 그룹의 초대코드로 써서, 친구들에게 준 코드가 계속 통하게 한다.
 */
function initDefaultGroup(d: DatabaseSync) {
  const done = d.prepare("SELECT value FROM meta WHERE key = 'groups_initialized'").get();
  if (done) return;
  d.exec("BEGIN");
  try {
    const users = d.prepare("SELECT id, is_admin FROM users ORDER BY id").all() as { id: number; is_admin: number }[];
    if (users.length > 0) {
      const owner = users.find((u) => u.is_admin) ?? users[0];
      const code = process.env.INVITE_CODE?.trim() || newInviteCode();
      const now = Date.now();
      const g = d
        .prepare("INSERT INTO share_groups(name, invite_code, owner_id, created_at) VALUES(?, ?, ?, ?)")
        .run("기본 그룹", code, owner.id, now);
      const ins = d.prepare("INSERT OR IGNORE INTO group_members(group_id, user_id, joined_at) VALUES(?, ?, ?)");
      for (const u of users) ins.run(g.lastInsertRowid, u.id, now);
    }
    d.prepare("INSERT INTO meta(key, value) VALUES('groups_initialized', '1')").run();
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

/** 헷갈리는 글자(0/O, 1/I/L)를 뺀 8자리 초대코드 */
export function newInviteCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(8);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/**
 * 구버전 DB(플랫폼당 계정 1개: accounts PK = (user_id, platform))를
 * 계정 여러 개를 지원하는 구조(accounts.id + games.account_id)로 옮긴다.
 * foreign_keys 가 꺼진 상태에서 호출해야 한다.
 */
function migrateMultiAccount(d: DatabaseSync) {
  const cols = d.prepare("PRAGMA table_info(accounts)").all() as { name: string }[];
  if (cols.length === 0 || cols.some((c) => c.name === "id")) return; // 새 DB 이거나 이미 옮김

  d.exec("BEGIN");
  try {
    d.exec(`
      DROP INDEX IF EXISTS games_title_norm;
      DROP INDEX IF EXISTS games_user;
      ALTER TABLE accounts RENAME TO accounts_old;
      ALTER TABLE games RENAME TO games_old;
    `);
    d.exec(SCHEMA);
    d.exec(`
      INSERT INTO accounts(user_id, platform, external_id, display_name, credentials_enc, last_synced_at, last_error)
        SELECT user_id, platform, external_id, display_name, credentials_enc, last_synced_at, last_error FROM accounts_old;
      -- 계정 행 없이 남아 있던 게임이 있으면 빈 계정을 만들어 붙인다
      INSERT INTO accounts(user_id, platform)
        SELECT DISTINCT g.user_id, g.platform FROM games_old g
        WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = g.user_id AND a.platform = g.platform);
      INSERT INTO games(id, user_id, account_id, platform, external_id, title, title_norm, image_url,
                        playtime_minutes, last_played_at, is_gamepass, manual)
        SELECT g.id, g.user_id,
               (SELECT MIN(a.id) FROM accounts a WHERE a.user_id = g.user_id AND a.platform = g.platform),
               g.platform, g.external_id, g.title, g.title_norm, g.image_url,
               g.playtime_minutes, g.last_played_at, g.is_gamepass, g.manual
        FROM games_old g;
      DROP TABLE games_old;
      DROP TABLE accounts_old;
    `);
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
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
    .replace(/\b(ps4|ps5)\s*&\s*(ps4|ps5)\b/g, " ")
    .replace(/(?<=[\p{L}\p{N}])\s*&\s*(?=[\p{L}\p{N}])/gu, " and ")
    // 플랫폼 표기 제거: "for Windows 10", "Windows용", "+ Launcher", "(PS4 & PS5)", "Standard Edition" 등
    .replace(/(windows|pc)\s*용/g, " ")
    .replace(/\(game preview\)|\(게임 프리뷰\)|(스탠다드|스탠더드|표준)\s*에디션|\b(windows(\s*10)?|pc)\s+edition\b|\bwindows\s*10\b/g, " ")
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
