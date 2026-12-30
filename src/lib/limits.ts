import "server-only";
import { isIP } from "node:net";

/**
 * 정해진 시간 안의 횟수 제한 (메모리에만 보관, 서버를 다시 시작하면 초기화).
 * key 가 null 이면 제한하지 않는다
 */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; until: number }>();
  const current = (key: string) => {
    const h = hits.get(key);
    return h && h.until > Date.now() ? h : undefined;
  };
  return {
    blocked(key: string | null): boolean {
      return key !== null && (current(key)?.n ?? 0) >= max;
    },
    hit(key: string | null) {
      if (key === null) return;
      const h = current(key);
      if (h) {
        h.n++;
        return;
      }
      const fresh = { n: 1, until: Date.now() + windowMs };
      hits.set(key, fresh);
      // IP 를 안내한 기간보다 오래 들고 있지 않도록 시간이 지나면 지운다
      setTimeout(() => {
        if (hits.get(key) === fresh) hits.delete(key);
      }, windowMs).unref();
    },
  };
}

/**
 * 접속한 사람의 IP. 역방향 프록시는 X-Forwarded-For 맨 뒤에 실제 접속 IP 를 덧붙이므로 맨 뒤 값만 믿는다
 * (앞쪽 값은 접속한 사람이 마음대로 적어 보낼 수 있다)
 */
export function clientIp(req: Request): string {
  const last = (req.headers.get("x-forwarded-for") ?? "").split(",").at(-1)!.trim();
  return last.replace(/^::ffff:/i, "").toLowerCase();
}

/**
 * IP 별 제한에 쓸 key. 공유기 안쪽이나 프록시 주소면 여러 사람이 같은 IP 로 보일 수 있어 null (제한하지 않음).
 * IPv6 는 한 사람이 주소를 아주 많이 쓸 수 있어 앞 64비트로 묶는다
 */
export function ipLimitKey(req: Request): string | null {
  const ip = clientIp(req);
  if (isIP(ip) === 4) {
    return /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(ip) ? null : ip;
  }
  if (isIP(ip) !== 6 || ip === "::1" || /^f[cde]/.test(ip)) return null;
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":");
}
