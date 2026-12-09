"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Item = { product_id: string; title: string; title_norm: string; image_url: string | null; on_pc: number; on_console: number };
type Filter = "all" | "pc" | "console" | "played";

export default function GamePassView({
  items,
  owners,
  isAdmin,
}: {
  items: Item[];
  owners: Record<string, string[]>;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!needle || i.title.toLowerCase().includes(needle)) &&
        (filter === "all" ||
          (filter === "pc" && i.on_pc) ||
          (filter === "console" && i.on_console) ||
          (filter === "played" && owners[i.title_norm])),
    );
  }, [items, owners, q, filter]);

  const FILTERS: [Filter, string][] = [
    ["all", "전체"],
    ["pc", "PC"],
    ["console", "콘솔"],
    ["played", "친구가 해본 게임"],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="게임 이름 검색"
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 sm:w-64"
        />
        {FILTERS.map(([f, label]) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1 text-sm ${
              filter === f ? "border-white bg-white text-black" : "border-zinc-700 text-zinc-300"
            }`}
          >
            {label}
          </button>
        ))}
        {isAdmin && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const res = await fetch("/api/gamepass", { method: "POST" });
              setBusy(false);
              if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? "실패");
              router.refresh();
            }}
            className="ml-auto rounded-lg border border-zinc-700 px-3 py-1.5 text-sm disabled:opacity-50"
          >
            {busy ? "갱신 중..." : "지금 갱신"}
          </button>
        )}
      </div>
      <p className="text-sm text-zinc-400">{list.length}개</p>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
        {list.map((i) => (
          <li key={i.product_id} className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
            <a href={`https://www.xbox.com/ko-KR/games/store/_/${i.product_id}`} target="_blank" rel="noreferrer">
              <div className="aspect-[2/3] bg-zinc-800">
                {i.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="space-y-0.5 p-2">
                <p className="line-clamp-2 text-xs font-medium leading-tight">{i.title}</p>
                <p className="text-[10px] text-zinc-400">{[i.on_pc && "PC", i.on_console && "콘솔"].filter(Boolean).join(" · ")}</p>
                {owners[i.title_norm] && <p className="line-clamp-1 text-[10px] text-green-400">👥 {owners[i.title_norm].join(", ")}</p>}
              </div>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
