"use client";

import { useMemo, useState } from "react";
import Avatar from "@/components/Avatar";
import { formatPlaytime, PLATFORM_INFO, PLATFORM_ORDER, PlatformBadge } from "@/components/platforms";
import type { GroupLibrary } from "@/lib/queries";

type Sort = "owners" | "title" | "playtime";

/** 한 번에 그리는 게임 수. 여러 명의 서재를 합치면 수천 개가 될 수 있어서 나눠 보여준다 */
const PAGE = 120;
/** 카드에 바로 보여주는 사람 수. 더 있으면 "외 N명"을 눌러 펼친다 */
const SHOWN_OWNERS = 3;

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm ${on ? "border-white bg-white text-black" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"}`;

/** 같은 그룹 사람들(나 포함)의 게임을 합쳐서 내 서재처럼 보여준다 */
export default function GroupLibraryView({ library, viewerId }: { library: GroupLibrary; viewerId: number }) {
  const { games, people, groups } = library;
  const [groupId, setGroupId] = useState<number | null>(null);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("owners");
  const [limit, setLimit] = useState(PAGE);
  const [opened, setOpened] = useState<string[]>([]);

  const available = PLATFORM_ORDER.filter((p) => games.some((g) => g.owners.some((o) => o.platforms.includes(p))));

  const list = useMemo(() => {
    const out = [];
    for (const g of games) {
      const owners = groupId === null ? g.owners : g.owners.filter((o) => people[o.userId].groupIds.includes(groupId));
      const owned = PLATFORM_ORDER.filter((p) => owners.some((o) => o.platforms.includes(p)));
      if (owners.length === 0 || (platforms.length > 0 && !owned.some((p) => platforms.includes(p)))) continue;
      out.push({ ...g, owners, platforms: owned, playtime: owners.reduce((n, o) => n + o.playtime, 0) });
    }
    const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, "ko");
    return out.sort((a, b) =>
      sort === "owners"
        ? b.owners.length - a.owners.length || byTitle(a, b)
        : sort === "playtime"
          ? b.playtime - a.playtime || byTitle(a, b)
          : byTitle(a, b),
    );
  }, [games, people, groupId, platforms, sort]);

  return (
    <div className="space-y-4">
      {groups.length > 1 && (
        <div role="group" aria-label="그룹" className="flex flex-wrap gap-2">
          {[{ id: null, name: "모든 그룹" }, ...groups].map((g) => (
            <button
              key={g.id ?? "all"}
              aria-pressed={groupId === g.id}
              onClick={() => {
                setGroupId(g.id);
                setLimit(PAGE);
              }}
              className={chip(groupId === g.id)}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {available.map((p) => (
          <button
            key={p}
            aria-pressed={platforms.includes(p)}
            onClick={() => {
              setPlatforms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
              setLimit(PAGE);
            }}
            className={chip(platforms.includes(p))}
          >
            {PLATFORM_INFO[p].label}
          </button>
        ))}
        <select
          aria-label="정렬"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as Sort);
            setLimit(PAGE);
          }}
          className="ml-auto rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm"
        >
          <option value="owners">많이 가진 순</option>
          <option value="title">이름순</option>
          <option value="playtime">플레이 시간순</option>
        </select>
      </div>

      <p className="text-sm text-zinc-400">{list.length}개 게임</p>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {list.slice(0, limit).map((g) => {
          const open = opened.includes(g.title_norm);
          const rest = g.owners.length - SHOWN_OWNERS;
          return (
            <li key={g.title_norm} className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
              <div className="flex aspect-[16/9] items-center justify-center bg-zinc-800">
                {g.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={g.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="px-2 text-center text-xs text-zinc-500">{g.title}</span>
                )}
              </div>
              <div className="space-y-1.5 p-2">
                <p className="line-clamp-2 text-sm font-medium leading-tight" title={g.title}>
                  {g.title}
                </p>
                <div className="flex flex-wrap gap-1">
                  {g.platforms.map((p) => (
                    <PlatformBadge key={p} platform={p} />
                  ))}
                  {g.in_gamepass && (
                    <span className="rounded bg-green-500 px-1.5 py-0.5 text-[10px] font-semibold text-black">Game Pass</span>
                  )}
                </div>
                <ul className="space-y-1 text-xs text-zinc-300">
                  {(open ? g.owners : g.owners.slice(0, SHOWN_OWNERS)).map((o) => {
                    const p = people[o.userId];
                    return (
                      <li key={o.userId} className="flex items-center gap-1.5">
                        <Avatar userId={o.userId} name={p.name} updatedAt={p.avatar} size={18} />
                        <span className="truncate">{o.userId === viewerId ? "나" : p.name}</span>
                        {formatPlaytime(o.playtime) && (
                          <span className="ml-auto shrink-0 text-zinc-500">{formatPlaytime(o.playtime)}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {rest > 0 && (
                  <button
                    aria-expanded={open}
                    onClick={() => setOpened((cur) => (open ? cur.filter((k) => k !== g.title_norm) : [...cur, g.title_norm]))}
                    className="text-xs text-zinc-400 hover:text-white"
                  >
                    {open ? "접기" : `외 ${rest}명 더 보기`}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {list.length > limit && (
        <button
          onClick={() => setLimit((n) => n + PAGE)}
          className="mx-auto block rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:border-zinc-500"
        >
          더 보기 ({list.length - limit}개 남음)
        </button>
      )}
    </div>
  );
}
