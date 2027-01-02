import "server-only";
import {
  exchangeAccessCodeForAuthTokens,
  exchangeNpssoForAccessCode,
  exchangeRefreshTokenForAuthTokens,
  getProfileFromAccountId,
  getPurchasedGames,
  getUserPlayedGames,
} from "psn-api";
import { keyFor } from "../gameNames";
import { fetchJson, PlatformError, type FetchedGame, type LinkResult, type SyncResult } from "./common";

type Creds = { refreshToken: string; refreshExpiresAt: number };
type Auth = { accessToken: string };

function toCreds(t: { refreshToken: string; refreshTokenExpiresIn: number }): Creds {
  return { refreshToken: t.refreshToken, refreshExpiresAt: Date.now() + t.refreshTokenExpiresIn * 1000 };
}

/** "PT12H3M4S" → 분 */
function parseDuration(d?: string): number | null {
  const m = d?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
  if (!m) return null;
  return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) + Math.round(Number(m[3] ?? 0) / 60);
}

export async function link(input: { npsso: string }): Promise<LinkResult> {
  // 사용자가 {"npsso":"..."} JSON 전체를 붙여넣어도 허용
  const raw = (input.npsso ?? "").trim();
  const npsso = raw.match(/"npsso"\s*:\s*"([^"]+)"/)?.[1] ?? raw;
  if (!/^[A-Za-z0-9]{40,100}$/.test(npsso)) throw new PlatformError("npsso 값 형식이 올바르지 않습니다 (64자리 문자열).");

  let tokens;
  try {
    const code = await exchangeNpssoForAccessCode(npsso);
    tokens = await exchangeAccessCodeForAuthTokens(code);
  } catch {
    throw new PlatformError("PSN 인증에 실패했습니다. npsso 값을 다시 복사해주세요 (로그아웃하면 무효화돼요).");
  }
  if (!tokens?.accessToken) throw new PlatformError("PSN 인증에 실패했습니다.");

  let onlineId: string | null = null;
  try {
    const p = (await getProfileFromAccountId(tokens, "me")) as { onlineId?: string };
    onlineId = p.onlineId ?? null;
  } catch {}

  return { externalId: onlineId, displayName: onlineId ?? "PlayStation", credentials: toCreds(tokens) };
}

type PlayedTitle = {
  titleId: string;
  name: string;
  localizedName?: string;
  imageUrl?: string;
  localizedImageUrl?: string;
  category?: string;
  playDuration?: string;
  lastPlayedDateTime?: string;
  /** "ps_plus" = 구독으로 받음. 그 외는 구매("none(purchased)", "none_purchased"), 디스크 등("other") */
  service?: string;
  concept?: { name?: string };
};
type PurchasedGame = { titleId: string; name: string; image?: { url?: string }; isActive?: boolean; membership?: "NONE" | "PS_PLUS" };

/** 게임 번호별 이름을 원하는 언어로. 라이브러리(psn-api)는 언어를 고를 수 없어서 직접 부른다. 실패하면 빈 목록 */
async function titleNames(auth: Auth, language: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    for (let offset = 0, page = 0; page < 20; page++) {
      const r = await fetchJson<{ titles?: PlayedTitle[]; nextOffset?: number }>(
        `https://m.np.playstation.com/api/gamelist/v2/users/me/titles?limit=200&offset=${offset}`,
        { headers: { Authorization: `Bearer ${auth.accessToken}`, "Accept-Language": language } },
        "PSN",
      );
      for (const t of r.titles ?? []) {
        const name = t.localizedName || t.concept?.name || t.name;
        if (name) out.set(t.titleId, name);
      }
      if (!r.nextOffset || !r.titles?.length) break;
      offset = r.nextOffset;
    }
  } catch {}
  return out;
}

export async function sync(creds: Creds | null): Promise<SyncResult> {
  if (!creds?.refreshToken) throw new PlatformError("PSN 계정을 다시 연결해주세요.");
  let tokens;
  try {
    tokens = await exchangeRefreshTokenForAuthTokens(creds.refreshToken);
  } catch {
    tokens = null;
  }
  if (!tokens?.accessToken) throw new PlatformError("PSN 로그인이 만료되었습니다. npsso로 다시 연결해주세요.");
  const auth: Auth = tokens;

  const [english, korean] = await Promise.all([titleNames(auth, "en-US"), titleNames(auth, "ko-KR")]);
  const byTitle = new Map<string, FetchedGame>();
  /** 같은 게임을 사기도 하고 PS Plus 로도 받았다면(PS4/PS5 판 등) 산 것으로 본다 */
  const mergePsPlus = (a?: boolean, b?: boolean) => (a === undefined ? b : b === undefined ? a : a && b);

  // 1) 플레이 기록 (디스크 게임 포함, 플레이 시간 있음). PS4 판과 PS5 판은 따로 오므로 시간을 합친다
  const seen = new Set<string>();
  for (let offset = 0, page = 0; page < 20; page++) {
    const r = (await getUserPlayedGames(auth as never, "me", { limit: 200, offset })) as {
      titles?: PlayedTitle[];
      nextOffset?: number;
      totalItemCount?: number;
    };
    for (const t of r.titles ?? []) {
      const title = korean.get(t.titleId) || t.localizedName || t.name;
      const titleEn = english.get(t.titleId) || t.name;
      if (!title || seen.has(t.titleId)) continue;
      seen.add(t.titleId);
      const key = keyFor(title, titleEn);
      const minutes = parseDuration(t.playDuration);
      const lastPlayedAt = t.lastPlayedDateTime ? Date.parse(t.lastPlayedDateTime) : null;
      const isPsPlus = t.service ? t.service === "ps_plus" : undefined;
      const known = byTitle.get(key);
      if (known) {
        if (minutes !== null) known.playtimeMinutes = (known.playtimeMinutes ?? 0) + minutes;
        if (lastPlayedAt) known.lastPlayedAt = Math.max(known.lastPlayedAt ?? 0, lastPlayedAt);
        known.isPsPlus = mergePsPlus(known.isPsPlus, isPsPlus);
        continue;
      }
      byTitle.set(key, {
        externalId: t.titleId,
        title,
        titleEn,
        imageUrl: t.localizedImageUrl || t.imageUrl || null,
        playtimeMinutes: minutes,
        lastPlayedAt,
        isPsPlus,
      });
    }
    if (!r.nextOffset || !r.titles?.length) break;
    offset = r.nextOffset;
  }

  // 2) 스토어 구매 목록 (아직 안 해본 디지털 구매 게임). 실패해도 플레이 기록만으로 진행
  try {
    for (let start = 0, page = 0; page < 20; page++) {
      const r = (await getPurchasedGames(auth as never, { size: 100, start })) as {
        data: { purchasedTitlesRetrieve: { games: PurchasedGame[]; pageInfo?: { totalCount?: number } } };
      };
      const games = r.data.purchasedTitlesRetrieve.games ?? [];
      for (const g of games) {
        if (!g.name || g.isActive === false) continue;
        const title = korean.get(g.titleId) || g.name;
        const titleEn = english.get(g.titleId) || g.name;
        const key = keyFor(title, titleEn);
        const isPsPlus = g.membership ? g.membership === "PS_PLUS" : undefined;
        const known = byTitle.get(key);
        if (known) known.isPsPlus = mergePsPlus(known.isPsPlus, isPsPlus);
        else byTitle.set(key, { externalId: g.titleId, title, titleEn, imageUrl: g.image?.url ?? null, isPsPlus });
      }
      start += games.length;
      if (games.length < 100) break;
    }
  } catch {}

  return { games: [...byTitle.values()], credentials: toCreds(tokens) };
}
