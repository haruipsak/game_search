import "server-only";

export const PLATFORMS = ["steam", "xbox", "epic", "psn", "nintendo"] as const;
export type Platform = (typeof PLATFORMS)[number];

export function isPlatform(p: string): p is Platform {
  return (PLATFORMS as readonly string[]).includes(p);
}

export type FetchedGame = {
  externalId: string;
  title: string;
  /** 영어 이름. 같은 게임을 묶는 기준이 된다. 모르면 비워 둔다 */
  titleEn?: string;
  imageUrl?: string | null;
  playtimeMinutes?: number | null;
  lastPlayedAt?: number | null; // epoch ms
  isGamepass?: boolean;
  /** PS Plus 구독으로 받은 게임인지. 알 수 없으면 비워 둔다 */
  isPsPlus?: boolean;
  /** 플랫폼이 성인용(성적인 내용)으로 표시한 게임인지. 내용 표시가 아예 없으면 비워 둔다 */
  adult?: boolean;
};

export type LinkResult = {
  externalId: string | null;
  displayName: string | null;
  credentials: unknown; // 암호화되어 저장됨
};

export type SyncResult = {
  games: FetchedGame[];
  /** 토큰이 갱신된 경우 새 자격증명 */
  credentials?: unknown;
};

export class PlatformError extends Error {}

export async function fetchJson<T>(url: string, init: RequestInit = {}, label = "API"): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000), cache: "no-store" });
  } catch (e) {
    throw new PlatformError(`${label} 요청 실패: ${(e as Error).message}`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new PlatformError(`${label} 오류 (HTTP ${res.status}) ${body.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

/** 동시 실행 수를 제한해서 비동기 작업을 처리 */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
