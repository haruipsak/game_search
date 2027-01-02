"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { squash } from "@/lib/searchText";
import GameImage from "./GameImage";
import GameSearchInput, { suggestFrom } from "./GameSearchInput";
import { formatPlaytime, PLATFORM_INFO, PLATFORM_ORDER, PlatformBadge } from "./platforms";

export type LibraryGame = {
  id: number;
  platform: string;
  title: string;
  title_norm: string;
  image_url: string | null;
  playtime_minutes: number | null;
  last_played_at: number | null;
  is_gamepass: number;
  manual: number;
  in_gamepass: number;
  title_en: string | null;
  names: string;
  hidden: number;
  adult: number;
};

type Merged = {
  key: string;
  title: string;
  sub: string | null;
  names: string;
  image: string | null;
  platforms: string[];
  playtime: number;
  lastPlayed: number;
  gamepass: boolean;
  hidden: boolean;
  /** 1 성인 게임, 2 Steam 에서 지워져 확인할 수 없음 */
  adult: number;
  entries: LibraryGame[];
};

type Sort = "title" | "playtime" | "recent";

export default function LibraryView({ games, emptyText, editable = false }: { games: LibraryGame[]; emptyText?: string; /** 내 서재: 게임마다 숨기기 버튼을 보여준다 */ editable?: boolean }) {
  const [q, setQ] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("title");
  const [gpOnly, setGpOnly] = useState(false);
  const [hiddenOnly, setHiddenOnly] = useState(false);
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function setHidden(m: Merged) {
    setBusy(true);
    const res = await fetch("/api/me/games", { method: "POST", body: JSON.stringify({ titleNorm: m.key, hidden: !m.hidden }) }).catch(() => null);
    if (!res?.ok) alert("바꾸지 못했어요. 잠시 뒤 다시 해 주세요.");
    setBusy(false);
    router.refresh();
  }

  const available = PLATFORM_ORDER.filter((p) => games.some((g) => g.platform === p));

  const merged = useMemo(() => {
    const map = new Map<string, Merged>();
    for (const g of games) {
      let m = map.get(g.title_norm);
      if (!m) {
        m = { key: g.title_norm, title: g.title, sub: g.title_en !== g.title ? g.title_en : null, names: g.names, image: null, platforms: [], playtime: 0, lastPlayed: 0, gamepass: false, hidden: !!g.hidden, adult: g.adult, entries: [] };
        map.set(g.title_norm, m);
      }
      m.entries.push(g);
      if (!m.platforms.includes(g.platform)) m.platforms.push(g.platform);
      // 이미지 우선순위: 스팀 가로형보다는 있는 것 아무거나, 없으면 다음 것
      m.image ??= g.image_url;
      m.playtime += g.playtime_minutes ?? 0;
      m.lastPlayed = Math.max(m.lastPlayed, g.last_played_at ?? 0);
      m.gamepass ||= !!g.in_gamepass || !!g.is_gamepass;
    }
    return [...map.values()];
  }, [games]);

  const list = useMemo(() => {
    const needle = squash(q);
    const out = merged.filter(
      (m) =>
        (!needle || m.names.includes(needle)) &&
        (platforms.length === 0 || m.platforms.some((p) => platforms.includes(p))) &&
        (!gpOnly || m.gamepass) &&
        (!hiddenOnly || m.hidden),
    );
    out.sort((a, b) =>
      sort === "playtime"
        ? b.playtime - a.playtime
        : sort === "recent"
          ? b.lastPlayed - a.lastPlayed
          : a.title.localeCompare(b.title, "ko"),
    );
    return out;
  }, [merged, q, platforms, sort, gpOnly, hiddenOnly]);
  const hiddenCount = merged.filter((m) => m.hidden).length;

  const toggle = (p: string) => setPlatforms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  if (games.length === 0) {
    return <p className="py-16 text-center text-zinc-400">{emptyText ?? "아직 게임이 없습니다."}</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <GameSearchInput
          value={q}
          onChange={setQ}
          suggest={(v) => suggestFrom(merged, v)}
          onPick={(s) => setQ(s.title)}
          placeholder="게임 이름 검색"
          className="w-full sm:w-64"
        />
        {available.map((p) => (
          <button
            key={p}
            onClick={() => toggle(p)}
            className={`rounded-full border px-3 py-1 text-sm ${
              platforms.includes(p) ? "border-white bg-white text-black" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            {PLATFORM_INFO[p]?.label} ({new Set(games.filter((g) => g.platform === p).map((g) => g.title_norm)).size})
          </button>
        ))}
        <button
          onClick={() => setGpOnly((v) => !v)}
          className={`rounded-full border px-3 py-1 text-sm ${
            gpOnly ? "border-green-400 bg-green-500 text-black" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
          }`}
        >
          Game Pass 포함
        </button>
        {editable && (hiddenCount > 0 || hiddenOnly) && (
          <button
            onClick={() => setHiddenOnly((v) => !v)}
            aria-pressed={hiddenOnly}
            className={`rounded-full border px-3 py-1 text-sm ${
              hiddenOnly ? "border-white bg-white text-black" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            숨긴 게임 ({hiddenCount})
          </button>
        )}
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          className="ml-auto rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm"
        >
          <option value="title">이름순</option>
          <option value="playtime">플레이 시간순</option>
          <option value="recent">최근 플레이순</option>
        </select>
      </div>

      <p className="text-sm text-zinc-400">
        {list.length}개 게임 {list.length !== merged.length && `(전체 ${merged.length}개)`}
      </p>

      {editable && <p className="text-xs text-zinc-500">게임 그림의 눈 모양을 누르면 그룹 사람들에게 숨기거나 보여줄 수 있어요.</p>}
      {editable && merged.some((m) => m.adult === 2 && m.hidden) && (
        <p className="text-xs break-keep text-zinc-500">
          ‘확인 안 됨’은 Steam에서 지워져 성인 게임인지 알 수 없는 게임이라 우선 숨겼어요. 성인 게임이 아니면 눈 모양을 눌러 보여주세요.
        </p>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {list.map((m) => (
          <li key={m.key} className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
            <div className="relative flex aspect-[16/9] items-center justify-center bg-zinc-800">
              <span className={`h-full w-full ${m.hidden ? "opacity-40" : ""}`}>
                <GameImage src={m.image} title={m.title} />
              </span>
              {editable && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setHidden(m)}
                  title={m.hidden ? "그룹 사람들에게 보이기" : "그룹 사람들에게 숨기기"}
                  aria-label={`${m.title} ${m.hidden ? "그룹 사람들에게 보이기" : "그룹 사람들에게 숨기기"}`}
                  className={`absolute top-1 right-1 flex h-8 w-8 items-center justify-center rounded-full ${
                    m.hidden ? "bg-white text-black" : "bg-black/60 text-zinc-200 hover:bg-black"
                  }`}
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                    {m.hidden && <path d="M4 4l16 16" />}
                  </svg>
                </button>
              )}
            </div>
            <div className="space-y-1 p-2">
              <p className="line-clamp-2 text-sm font-medium leading-tight" title={m.title}>
                {m.title}
              </p>
              <div className="flex flex-wrap gap-1">
                {m.platforms.map((p) => (
                  <PlatformBadge key={p} platform={p} />
                ))}
                {editable && m.hidden && <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold text-black">나만 보기</span>}
                {editable && m.adult === 2 && <span className="rounded bg-amber-700 px-1.5 py-0.5 text-[10px] font-semibold">확인 안 됨</span>}
                {editable && m.adult === 1 && <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold">성인</span>}
                {m.gamepass && (
                  <span className="rounded bg-green-500 px-1.5 py-0.5 text-[10px] font-semibold text-black">Game Pass</span>
                )}
              </div>
              {formatPlaytime(m.playtime) && <p className="text-xs text-zinc-400">{formatPlaytime(m.playtime)} 플레이</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
