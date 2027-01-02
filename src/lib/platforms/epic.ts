import "server-only";
import { fetchJson, mapLimit, PlatformError, type FetchedGame, type LinkResult, type SyncResult } from "./common";

/**
 * Epic Games Store 는 공식 라이브러리 API 가 없어서
 * 오픈소스 런처 Legendary 와 같은 방식(런처 클라이언트 인증코드 교환)을 사용한다.
 */
const CLIENT_ID = "34a02cf8f4414e29b15921876da36f9a";
const CLIENT_SECRET = "daafbccc737745039dffe53d94fc76cf";
const OAUTH = "https://account-public-service-prod.ol.epicgames.com/account/api/oauth/token";
const LIBRARY = "https://library-service.live.use1a.on.epicgames.com/library/api/public";
const CATALOG = "https://catalog-public-service-prod06.ol.epicgames.com/catalog/api/shared/namespace";
/** Node 기본 User-Agent 로 요청하면 Epic 쪽 방화벽이 HTML 403 으로 막는 경우가 있어 Legendary 와 같은 값을 쓴다 */
const USER_AGENT = "UELauncher/11.0.1-14907503+++Portal+Release-Live Windows/10.0.19041.1.256.64bit";

export const AUTH_CODE_URL = `https://www.epicgames.com/id/login?redirectUrl=${encodeURIComponent(
  `https://www.epicgames.com/id/api/redirect?clientId=${CLIENT_ID}&responseType=code`,
)}`;

type Creds = { refreshToken: string; refreshExpiresAt: string; accountId: string };
type TokenRes = {
  access_token: string;
  refresh_token: string;
  refresh_expires_at: string;
  account_id: string;
  displayName?: string;
};

async function token(body: Record<string, string>): Promise<TokenRes> {
  return fetchJson<TokenRes>(
    OAUTH,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
      },
      body: new URLSearchParams({ ...body, token_type: "eg1" }),
    },
    "Epic 인증",
  );
}

/** 사용자가 붙여넣은 값(인증코드 혹은 JSON 전체)에서 authorizationCode 추출 */
function extractCode(input: string): string {
  const s = input.trim();
  const m = s.match(/"authorizationCode"\s*:\s*"([0-9a-f]{32})"/i);
  if (m) return m[1];
  if (/^[0-9a-f]{32}$/i.test(s)) return s;
  throw new PlatformError("인증코드 형식이 올바르지 않습니다. 32자리 authorizationCode 값을 붙여넣으세요.");
}

export async function link(input: { code: string }): Promise<LinkResult> {
  const t = await token({ grant_type: "authorization_code", code: extractCode(input.code ?? "") });
  return {
    externalId: t.account_id,
    displayName: t.displayName ?? t.account_id,
    credentials: { refreshToken: t.refresh_token, refreshExpiresAt: t.refresh_expires_at, accountId: t.account_id } satisfies Creds,
  };
}

type LibRecord = { namespace: string; catalogItemId: string; appName: string; sandboxType?: string };
type CatalogItem = {
  title: string;
  keyImages?: { type: string; url: string }[];
  categories?: { path: string }[];
  mainGameItem?: unknown;
};

export async function sync(creds: Creds | null): Promise<SyncResult> {
  if (!creds?.refreshToken) throw new PlatformError("Epic 계정을 다시 연결해주세요.");
  let t: TokenRes;
  try {
    t = await token({ grant_type: "refresh_token", refresh_token: creds.refreshToken });
  } catch {
    throw new PlatformError("Epic 로그인이 만료되었습니다. 인증코드로 다시 연결해주세요.");
  }
  const auth = { Authorization: `bearer ${t.access_token}`, "User-Agent": USER_AGENT };

  // 1) 라이브러리 레코드 (페이지네이션)
  const records: LibRecord[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page++) {
    const url = `${LIBRARY}/items?includeMetadata=true${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const r = await fetchJson<{ records: LibRecord[]; responseMetadata?: { nextCursor?: string } }>(url, { headers: auth }, "Epic 라이브러리");
    records.push(...r.records);
    cursor = r.responseMetadata?.nextCursor;
    if (!cursor) break;
  }
  const filtered = records.filter((r) => r.namespace !== "ue" && r.sandboxType !== "PRIVATE");

  // 2) 플레이 시간 (실패해도 무시)
  const playtime = new Map<string, number>();
  try {
    const pt = await fetchJson<{ artifactId: string; totalTime: number }[]>(
      `${LIBRARY}/playtime/account/${t.account_id}/all`,
      { headers: auth },
      "Epic 플레이타임",
    );
    for (const p of pt) playtime.set(p.artifactId, Math.round(p.totalTime / 60));
  } catch {}

  // 3) 카탈로그에서 제목/이미지 조회 (네임스페이스별)
  const byNs = new Map<string, LibRecord[]>();
  for (const r of filtered) byNs.set(r.namespace, [...(byNs.get(r.namespace) ?? []), r]);

  const results = await mapLimit([...byNs.entries()], 8, async ([ns, recs]) => {
    const ids = recs.map((r) => `id=${r.catalogItemId}`).join("&");
    try {
      const catalog = (locale: string) =>
        fetchJson<Record<string, CatalogItem>>(
          `${CATALOG}/${ns}/bulk/items?${ids}&includeDLCDetails=true&includeMainGameDetails=true&country=KR&locale=${locale}`,
          { headers: auth },
          "Epic 카탈로그",
        );
      // 영어 이름을 못 받아도 동기화는 계속한다
      const [items, english] = await Promise.all([catalog("ko"), catalog("en").catch((): Record<string, CatalogItem> => ({}))]);
      const games: FetchedGame[] = [];
      for (const rec of recs) {
        const it = items[rec.catalogItemId];
        if (!it) continue;
        const cats = (it.categories ?? []).map((c) => c.path);
        if (it.mainGameItem || cats.includes("addons") || cats.includes("digitalextras")) continue; // DLC 제외
        if (cats.length > 0 && !cats.includes("games") && !cats.includes("applications")) continue;
        const img =
          it.keyImages?.find((k) => k.type === "DieselGameBoxTall") ??
          it.keyImages?.find((k) => k.type === "DieselGameBox") ??
          it.keyImages?.find((k) => k.type === "Thumbnail") ??
          it.keyImages?.[0];
        games.push({
          externalId: rec.appName || rec.catalogItemId,
          title: it.title,
          titleEn: english[rec.catalogItemId]?.title,
          imageUrl: img?.url ?? null,
          playtimeMinutes: playtime.get(rec.appName) ?? null,
        });
      }
      return games;
    } catch {
      return [];
    }
  });

  return {
    games: results.flat(),
    credentials: { refreshToken: t.refresh_token, refreshExpiresAt: t.refresh_expires_at, accountId: t.account_id } satisfies Creds,
  };
}
