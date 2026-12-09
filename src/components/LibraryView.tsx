"use client";

import { useMemo, useState } from "react";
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
};

type Merged = {
  key: string;
  title: string;
  image: string | null;
  platforms: string[];
  playtime: number;
  lastPlayed: number;
  gamepass: boolean;
  entries: LibraryGame[];
};

type Sort = "title" | "playtime" | "recent";

export default function LibraryView({ games, emptyText }: { games: LibraryGame[]; emptyText?: string }) {
  const [q, setQ] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("title");
  const [gpOnly, setGpOnly] = useState(false);

  const available = PLATFORM_ORDER.filter((p) => games.some((g) => g.platform === p));

  const merged = useMemo(() => {
    const map = new Map<string, Merged>();
    for (const g of games) {
      let m = map.get(g.title_norm);
      if (!m) {
        m = { key: g.title_norm, title: g.title, image: null, platforms: [], playtime: 0, lastPlayed: 0, gamepass: false, entries: [] };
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
    const needle = q.trim().toLowerCase();
    const out = merged.filter(
      (m) =>
        (!needle || m.title.toLowerCase().includes(needle)) &&
        (platforms.length === 0 || m.platforms.some((p) => platforms.includes(p))) &&
        (!gpOnly || m.gamepass),
    );
    out.sort((a, b) =>
      sort === "playtime"
        ? b.playtime - a.playtime
        : sort === "recent"
          ? b.lastPlayed - a.lastPlayed
          : a.title.localeCompare(b.title, "ko"),
    );
    return out;
  }, [merged, q, platforms, sort, gpOnly]);

  const toggle = (p: string) => setPlatforms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  if (games.length === 0) {
    return <p className="py-16 text-center text-zinc-400">{emptyText ?? "아직 게임이 없습니다."}</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="게임 이름 검색"
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 sm:w-64"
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

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {list.map((m) => (
          <li key={m.key} className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
            <div className="flex aspect-[16/9] items-center justify-center bg-zinc-800">
              {m.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.image} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <span className="px-2 text-center text-xs text-zinc-500">{m.title}</span>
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
