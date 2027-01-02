export const PLATFORM_INFO: Record<string, { label: string; short: string; color: string }> = {
  steam: { label: "Steam", short: "Steam", color: "bg-sky-700" },
  xbox: { label: "Xbox", short: "Xbox", color: "bg-green-600" },
  epic: { label: "Epic Games", short: "Epic", color: "bg-zinc-600" },
  psn: { label: "PlayStation", short: "PS", color: "bg-blue-700" },
  nintendo: { label: "Nintendo", short: "Switch", color: "bg-red-600" },
};

export const PLATFORM_ORDER = ["steam", "xbox", "epic", "psn", "nintendo"];

export function PlatformBadge({ platform }: { platform: string }) {
  const p = PLATFORM_INFO[platform];
  return (
    <span className={`${p?.color ?? "bg-zinc-700"} rounded px-1.5 py-0.5 text-[10px] font-semibold text-white`}>
      {p?.short ?? platform}
    </span>
  );
}

export function formatPlaytime(min: number | null | undefined): string | null {
  if (!min) return null;
  if (min < 60) return `${min}분`;
  return `${Math.round(min / 6) / 10}시간`;
}

/** 순위처럼 큰 시간용: 10시간부터는 소수점 없이 */
export function formatHours(min: number): string {
  return min < 600 ? (formatPlaytime(min) ?? "0분") : `${Math.round(min / 60).toLocaleString("ko-KR")}시간`;
}

export function formatDate(ts: number | null | undefined): string {
  if (!ts) return "-";
  return new Date(ts).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" });
}
