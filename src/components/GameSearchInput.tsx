"use client";

import { useEffect, useId, useRef, useState } from "react";
import GameImage from "./GameImage";
import { searchScore, squash } from "@/lib/searchText";

export type Suggestion = { key: string; title: string; /** 다른 언어 이름 */ sub?: string | null; image: string | null };
export type SearchableGame = Suggestion & { names: string };

const MAX = 8;

/** 이미 화면에 있는 목록에서 추천 찾기: 똑같은 이름 → 앞부분이 같은 이름 → 중간에 들어간 이름 순 */
export function suggestFrom(games: SearchableGame[], q: string): Suggestion[] {
  const needle = squash(q);
  return games
    .map((g) => ({ g, score: searchScore(g.names, needle) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.g.title.length - b.g.title.length || a.g.title.localeCompare(b.g.title, "ko"))
    .slice(0, MAX)
    .map((x) => x.g);
}

/** 게임 이름 검색칸. 아래에 그림과 함께 예상 게임을 보여준다 */
export default function GameSearchInput({
  value,
  onChange,
  suggest,
  onPick,
  className = "",
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  suggest: (q: string, signal: AbortSignal) => Suggestion[] | Promise<Suggestion[]>;
  onPick: (s: Suggestion) => void;
  className?: string;
  name?: string;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const pending = useRef<{ timer?: ReturnType<typeof setTimeout>; abort?: AbortController }>({});

  const cancel = () => {
    clearTimeout(pending.current.timer);
    pending.current.abort?.abort();
  };
  useEffect(() => cancel, []);

  function update(v: string) {
    onChange(v);
    setActive(-1);
    cancel();
    if (!squash(v)) {
      setItems([]);
      setOpen(false);
      return;
    }
    const abort = new AbortController();
    pending.current.abort = abort;
    pending.current.timer = setTimeout(async () => {
      try {
        const next = await suggest(v, abort.signal);
        if (abort.signal.aborted) return;
        setItems(next);
        setOpen(true);
      } catch {
        // 추천을 못 받아도 검색은 그대로 할 수 있다
      }
    }, 120);
  }

  function pick(s: Suggestion) {
    cancel();
    setOpen(false);
    setActive(-1);
    onPick(s);
  }

  const shown = open && items.length > 0;
  return (
    <div className={`relative ${className}`}>
      <input
        {...rest}
        value={value}
        role="combobox"
        aria-label="게임 이름 검색"
        aria-expanded={shown}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        onChange={(e) => update(e.target.value)}
        onFocus={() => setOpen(items.length > 0 && squash(value) !== "")}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          // 한글을 조합하는 중의 Enter·화살표는 글자 입력용이다
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && !(shown && active >= 0)) {
            cancel();
            setOpen(false);
          }
          if (!shown) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const n = items.length + 1; // 맨 끝 다음은 직접 쓴 검색어로 돌아간다
            setActive((a) => ((a + 1 + (e.key === "ArrowDown" ? 1 : n - 1)) % n) - 1);
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            pick(items[active]);
          } else if (e.key === "Escape") {
            e.preventDefault();
            setOpen(false);
          }
        }}
        className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2"
      />
      {shown && (
        <ul
          id={id}
          role="listbox"
          aria-label="예상 게임"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-96 min-w-64 overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-900 py-1 shadow-xl"
        >
          {items.map((s, i) => (
            <li
              key={s.key}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // 누르는 순간 입력칸이 포커스를 잃어 목록이 닫히지 않게 한다
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(s)}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 px-3 py-1.5 ${i === active ? "bg-zinc-800" : ""}`}
            >
              <span className="h-9 w-16 shrink-0 overflow-hidden rounded bg-zinc-800">
                <GameImage src={s.image} title={s.title} small />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm">{s.title}</span>
                {s.sub && <span className="block truncate text-xs text-zinc-500">{s.sub}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
