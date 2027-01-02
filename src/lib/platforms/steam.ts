import "server-only";
import { fetchJson, PlatformError, type FetchedGame, type LinkResult, type SyncResult } from "./common";

/** Steam 내용 표시: 3 성인 전용 성적인 내용, 4 잦은 노출이나 성적인 내용. 1(일부 노출)은 엘든 링 같은 보통 게임에도 흔해서 뺀다 */
export const isAdult = (descriptors?: number[]) => !!descriptors?.some((d) => d === 3 || d === 4);

const API = "https://api.steampowered.com";

function apiKey(): string {
  const k = process.env.STEAM_API_KEY;
  if (!k) throw new PlatformError("서버에 STEAM_API_KEY가 설정되지 않았습니다. 관리자에게 문의하세요.");
  return k;
}

/** SteamID64, 프로필 URL, 커스텀 URL 이름 모두 허용 */
async function resolveSteamId(input: string): Promise<string> {
  const s = input.trim();
  if (/^\d{17}$/.test(s)) return s;
  const prof = s.match(/steamcommunity\.com\/profiles\/(\d{17})/);
  if (prof) return prof[1];
  const vanity = s.match(/steamcommunity\.com\/id\/([^/?#]+)/)?.[1] ?? s;
  if (!/^[\w-]{2,64}$/.test(vanity)) throw new PlatformError("올바른 Steam ID 또는 프로필 URL이 아닙니다.");
  const r = await fetchJson<{ response: { success: number; steamid?: string } }>(
    `${API}/ISteamUser/ResolveVanityURL/v1/?key=${apiKey()}&vanityurl=${encodeURIComponent(vanity)}`,
    {},
    "Steam",
  );
  if (r.response.success !== 1 || !r.response.steamid) throw new PlatformError("해당 Steam 프로필을 찾을 수 없습니다.");
  return r.response.steamid;
}

export async function link(input: { profile: string }): Promise<LinkResult> {
  const steamId = await resolveSteamId(input.profile ?? "");
  const r = await fetchJson<{ response: { players: { personaname: string }[] } }>(
    `${API}/ISteamUser/GetPlayerSummaries/v2/?key=${apiKey()}&steamids=${steamId}`,
    {},
    "Steam",
  );
  return { externalId: steamId, displayName: r.response.players[0]?.personaname ?? steamId, credentials: null };
}

type OwnedGame = { appid: number; name: string; playtime_forever: number; rtime_last_played?: number; content_descriptorids?: number[] };

export async function sync(steamId: string): Promise<SyncResult> {
  const r = await fetchJson<{ response: { game_count?: number; games?: OwnedGame[] } }>(
    `${API}/IPlayerService/GetOwnedGames/v1/?key=${apiKey()}&steamid=${steamId}&include_appinfo=1&include_extended_appinfo=1&include_played_free_games=1&format=json`,
    {},
    "Steam",
  );
  if (r.response.games === undefined) {
    throw new PlatformError(
      "게임 목록을 가져오지 못했습니다. Steam 프로필 > 개인정보 설정에서 '게임 세부 정보'를 '공개'로 바꿔주세요.",
    );
  }
  const games: FetchedGame[] = r.response.games.map((g) => ({
    externalId: String(g.appid),
    title: g.name,
    titleEn: g.name,
    // 예전 게임용 주소. 요즘 게임은 주소가 달라서 gameLookup.ts 가 정확한 주소로 바꾼다
    imageUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.appid}/header.jpg`,
    playtimeMinutes: g.playtime_forever,
    lastPlayedAt: g.rtime_last_played ? g.rtime_last_played * 1000 : null,
    adult: g.content_descriptorids?.length ? isAdult(g.content_descriptorids) : undefined,
  }));
  return { games };
}
