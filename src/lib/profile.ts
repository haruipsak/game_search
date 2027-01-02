import "server-only";
import { sharedSql } from "./sharing";
import { getDb, plain, tx } from "./db";
import { HttpError } from "./auth";
import { firstFrameGif, gifSize, MAX_GIF_BYTES, MAX_GIF_SIDE } from "./gif";

/**
 * 게임 닉네임 / 친구 추가 정보. 라이브러리 공개 여부와 상관없이 같은 그룹 사람에게 항상 공유된다.
 * (Discord 서버 초대 링크는 개인이 아니라 그룹 단위로 둔다: groups.ts 의 setGroupDiscord)
 */
export const GAMER_TAG_KEYS = ["steam", "xbox", "psn", "nintendo", "discord"] as const;
export type GamerTagKey = (typeof GAMER_TAG_KEYS)[number];
export type GamerTags = Partial<Record<GamerTagKey, string>>;

export const MAX_FAVORITES = 6;
const MAX_BIO = 100;
const MAX_TAG = 40;
/** 브라우저에서 256x256 으로 줄여서 올리므로 보통 20~40KB. 넉넉히 300KB 까지 허용 (움직이는 GIF 는 원본 그대로라 MAX_GIF_BYTES) */
const MAX_AVATAR_BYTES = 300 * 1024;

export type FavoriteGame = { title_norm: string; title: string; image_url: string | null };
export type Profile = {
  bio: string;
  gamer_tags: GamerTags;
  favorites: FavoriteGame[];
  avatar_updated_at: number | null;
};

export function parseTags(json: string | null): GamerTags {
  if (!json) return {};
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const out: GamerTags = {};
    for (const k of GAMER_TAG_KEYS) if (typeof raw[k] === "string" && raw[k]) out[k] = raw[k] as string;
    return out;
  } catch {
    return {};
  }
}

/** shared: 남에게 보여줄 때. 숨긴 게임은 자주 하는 게임에서도 뺀다 */
export function getProfile(userId: number, shared = false): Profile {
  const db = getDb();
  const u = db.prepare("SELECT bio, gamer_tags, avatar_updated_at FROM users WHERE id = ?").get(userId) as
    | { bio: string | null; gamer_tags: string | null; avatar_updated_at: number | null }
    | undefined;
  // 서재에서 사라진 게임(계정 연결 해제 등)은 자동으로 빠진다
  const favorites = db
    .prepare(
      `SELECT f.title_norm,
              (SELECT g.title FROM games g WHERE g.user_id = f.user_id AND g.title_norm = f.title_norm LIMIT 1) AS title,
              COALESCE((SELECT n.image_url FROM game_names n WHERE n.title_norm = f.title_norm),
                (SELECT MAX(g.image_url) FROM games g WHERE g.user_id = f.user_id AND g.title_norm = f.title_norm)) AS image_url
       FROM user_favorites f WHERE f.user_id = ?${shared ? ` AND ${sharedSql("f.user_id", "f.title_norm")}` : ""} ORDER BY f.position`,
    )
    .all(userId)
    .map(plain)
    .filter((r) => (r as FavoriteGame).title) as FavoriteGame[];
  return {
    bio: u?.bio ?? "",
    gamer_tags: parseTags(u?.gamer_tags ?? null),
    favorites,
    avatar_updated_at: u?.avatar_updated_at ?? null,
  };
}

export type ProfileInput = { bio?: unknown; gamerTags?: unknown; favorites?: unknown };

export function updateProfile(userId: number, input: ProfileInput) {
  const db = getDb();
  if (typeof input.bio === "string") {
    const bio = input.bio.replace(/\s+/g, " ").trim();
    if (bio.length > MAX_BIO) throw new HttpError(400, `소개는 ${MAX_BIO}자까지 쓸 수 있어요.`);
    db.prepare("UPDATE users SET bio = ? WHERE id = ?").run(bio || null, userId);
  }
  if (input.gamerTags && typeof input.gamerTags === "object") {
    const raw = input.gamerTags as Record<string, unknown>;
    const tags: GamerTags = {};
    for (const k of GAMER_TAG_KEYS) {
      const v = typeof raw[k] === "string" ? (raw[k] as string).trim() : "";
      if (v.length > MAX_TAG) throw new HttpError(400, `닉네임은 ${MAX_TAG}자까지 쓸 수 있어요.`);
      if (v) tags[k] = v;
    }
    db.prepare("UPDATE users SET gamer_tags = ? WHERE id = ?").run(
      Object.keys(tags).length ? JSON.stringify(tags) : null,
      userId,
    );
  }
  if (Array.isArray(input.favorites)) {
    const list = [...new Set(input.favorites.filter((x): x is string => typeof x === "string"))];
    if (list.length > MAX_FAVORITES) throw new HttpError(400, `자주 하는 게임은 ${MAX_FAVORITES}개까지 고를 수 있어요.`);
    const owns = db.prepare("SELECT 1 FROM games WHERE user_id = ? AND title_norm = ? LIMIT 1");
    for (const t of list) if (!owns.get(userId, t)) throw new HttpError(400, "내 서재에 있는 게임만 고를 수 있어요.");
    tx(() => {
      db.prepare("DELETE FROM user_favorites WHERE user_id = ?").run(userId);
      const ins = db.prepare("INSERT INTO user_favorites(user_id, title_norm, position) VALUES(?, ?, ?)");
      list.forEach((t, i) => ins.run(userId, t, i));
    });
  }
}

/**
 * "discord.gg/abc", "https://discord.com/invite/abc", "abc" 모두 https://discord.gg/abc 로.
 * 화면에서 링크로 쓰이므로 Discord 초대 형식이 아니면 거절한다 (다른 사이트 링크 방지)
 */
export function normalizeDiscordInvite(v: string): string {
  const m = v.match(/^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]{2,32})\/?$/i);
  const code = m?.[1] ?? (/^[A-Za-z0-9-]{2,32}$/.test(v) ? v : null);
  if (!code) throw new HttpError(400, "Discord 초대 링크 형식이 아니에요. (예: https://discord.gg/abc123)");
  return `https://discord.gg/${code}`;
}

/** 확장자나 Content-Type 이 아니라 파일 앞부분(매직 바이트)으로 실제 이미지 형식을 판별 */
function sniffImage(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | "image/gif" | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = (s: number, e: number) => String.fromCharCode(...b.subarray(s, e));
  if (b.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b.length > 13 && (ascii(0, 6) === "GIF89a" || ascii(0, 6) === "GIF87a")) return "image/gif";
  return null;
}

export function setAvatar(userId: number, bytes: Uint8Array) {
  if (bytes.length === 0) throw new HttpError(400, "사진 파일이 비어 있어요.");
  const type = sniffImage(bytes);
  if (!type) throw new HttpError(400, "JPG, PNG, WebP, GIF 사진만 올릴 수 있어요.");
  if (type === "image/gif") {
    if (bytes.length > MAX_GIF_BYTES) throw new HttpError(400, "GIF는 2MB까지 올릴 수 있어요.");
    const { width, height } = gifSize(bytes);
    if (!width || !height || !firstFrameGif(bytes)) throw new HttpError(400, "이 GIF는 읽을 수 없어요. 다른 파일로 골라주세요.");
    if (width > MAX_GIF_SIDE || height > MAX_GIF_SIDE) {
      throw new HttpError(400, `GIF는 가로세로 ${MAX_GIF_SIDE}픽셀까지 올릴 수 있어요.`);
    }
  } else if (bytes.length > MAX_AVATAR_BYTES) {
    throw new HttpError(400, "사진이 너무 커요. 다른 사진을 골라주세요.");
  }
  getDb()
    .prepare("UPDATE users SET avatar = ?, avatar_type = ?, avatar_updated_at = ? WHERE id = ?")
    .run(bytes, type, Date.now(), userId);
}

export function removeAvatar(userId: number) {
  getDb().prepare("UPDATE users SET avatar = NULL, avatar_type = NULL, avatar_updated_at = NULL WHERE id = ?").run(userId);
}

export function getAvatar(userId: number): { data: Uint8Array; type: string } | undefined {
  const r = getDb().prepare("SELECT avatar, avatar_type FROM users WHERE id = ? AND avatar IS NOT NULL").get(userId) as
    | { avatar: Uint8Array; avatar_type: string }
    | undefined;
  return r ? { data: r.avatar, type: r.avatar_type } : undefined;
}
