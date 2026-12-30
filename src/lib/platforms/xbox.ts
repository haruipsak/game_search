import "server-only";
import { fetchJson, PlatformError, type FetchedGame, type LinkResult, type SyncResult } from "./common";

/**
 * Xbox 연동은 OpenXBL(https://xbl.io) 을 사용한다.
 * 각 사용자가 xbl.io 에 Xbox 계정으로 로그인한 뒤 발급받은 개인 API 키를 등록한다.
 */
// 예전 주소(https://xbl.io/api/v2)는 더 이상 JSON 을 제대로 돌려주지 않는다
const API = "https://api.xbl.io/v2";

function headers(apiKey: string) {
  return { "X-Authorization": apiKey, Accept: "application/json", "Accept-Language": "ko-KR" };
}

type Creds = { apiKey: string };
type ProfileUser = { id?: string; xuid?: string; settings?: { id: string; value: string }[]; gamertag?: string };
type Obj = Record<string, unknown>;

/** 응답이 { profileUsers } 이거나 { content: { profileUsers } } / { people: [...] } 처럼 감싸져 있어도 찾는다 */
function findProfile(r: Obj): ProfileUser | undefined {
  const inner = (r.content ?? r.data ?? r) as Obj;
  const list = (inner.profileUsers ?? inner.people ?? r.profileUsers ?? r.people) as ProfileUser[] | undefined;
  return Array.isArray(list) ? list[0] : undefined;
}

export async function link(input: { apiKey: string }): Promise<LinkResult> {
  const apiKey = (input.apiKey ?? "").trim();
  if (!apiKey) throw new PlatformError("OpenXBL API 키를 입력하세요.");
  const r = await fetchJson<Obj>(`${API}/account`, { headers: headers(apiKey) }, "OpenXBL");
  const p = findProfile(r);
  const id = p?.id ?? p?.xuid;
  if (!p || !id) {
    // 원인 파악용으로 응답의 최상위 키 이름만 보여준다 (값은 노출하지 않음)
    const keys = r && typeof r === "object" ? Object.keys(r).slice(0, 10).join(", ") : typeof r;
    throw new PlatformError(`OpenXBL 계정 정보를 확인할 수 없습니다. API 키를 확인하세요. (응답 항목: ${keys || "없음"})`);
  }
  const gamertag = p.settings?.find((s) => s.id === "Gamertag")?.value ?? p.gamertag ?? id;
  return { externalId: id, displayName: gamertag, credentials: { apiKey } satisfies Creds };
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
  const r = await fetchJson<{ titles?: Title[]; content?: { titles?: Title[] } }>(
    `${API}/player/titleHistory`,
    { headers: headers(creds.apiKey) },
    "OpenXBL",
  );
  const games: FetchedGame[] = (r.titles ?? r.content?.titles ?? [])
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
