import "server-only";
import { fetchJson, PlatformError, type FetchedGame, type LinkResult, type SyncResult } from "./common";

/**
 * Xbox 연동은 OpenXBL(https://xbl.io) 을 사용한다.
 * 각 사용자가 xbl.io 에 Xbox 계정으로 로그인한 뒤 발급받은 개인 API 키를 등록한다.
 */
const API = "https://xbl.io/api/v2";

function headers(apiKey: string) {
  return { "X-Authorization": apiKey, Accept: "application/json", "Accept-Language": "ko-KR" };
}

type Creds = { apiKey: string };

export async function link(input: { apiKey: string }): Promise<LinkResult> {
  const apiKey = (input.apiKey ?? "").trim();
  if (!apiKey) throw new PlatformError("OpenXBL API 키를 입력하세요.");
  const r = await fetchJson<{ profileUsers?: { id: string; settings: { id: string; value: string }[] }[] }>(
    `${API}/account`,
    { headers: headers(apiKey) },
    "OpenXBL",
  );
  const p = r.profileUsers?.[0];
  if (!p) throw new PlatformError("OpenXBL 계정 정보를 확인할 수 없습니다. API 키를 확인하세요.");
  const gamertag = p.settings.find((s) => s.id === "Gamertag")?.value ?? p.id;
  return { externalId: p.id, displayName: gamertag, credentials: { apiKey } satisfies Creds };
}

type Title = {
  titleId: string;
  name: string;
  type: string;
  displayImage?: string;
  titleHistory?: { lastTimePlayed?: string };
  gamePass?: { isGamePass?: boolean };
};

export async function sync(creds: Creds | null): Promise<SyncResult> {
  if (!creds?.apiKey) throw new PlatformError("Xbox 계정을 다시 연결해주세요.");
  const r = await fetchJson<{ titles?: Title[] }>(`${API}/player/titleHistory`, { headers: headers(creds.apiKey) }, "OpenXBL");
  const games: FetchedGame[] = (r.titles ?? [])
    .filter((t) => t.type === "Game")
    .map((t) => ({
      externalId: t.titleId,
      title: t.name,
      imageUrl: t.displayImage ?? null,
      lastPlayedAt: t.titleHistory?.lastTimePlayed ? Date.parse(t.titleHistory.lastTimePlayed) : null,
      isGamepass: !!t.gamePass?.isGamePass,
    }));
  return { games };
}
