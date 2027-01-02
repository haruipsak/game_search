"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PlayRecord } from "@/lib/discordPlay";
import { formatHours } from "./platforms";

const time = (ms: number) => formatHours(Math.floor(ms / 60_000));

/** Discord 로 잰 게임별 접속 시간. editable 이면 기록에서 빼는 버튼을 보여준다 */
export default function PlayRecords({ records, editable = false }: { records: PlayRecord[]; editable?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (records.length === 0) return null;

  async function hide(r: PlayRecord) {
    setBusy(true);
    const res = await fetch("/api/me/discord", {
      method: "POST",
      body: JSON.stringify({ action: "hide", titleNorm: r.title_norm, hidden: !r.hidden }),
    }).catch(() => null);
    setError(!res?.ok);
    setBusy(false);
    router.refresh();
  }

  return (
    <details open className="rounded-xl border border-zinc-800">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
        Discord 접속 시간 <span className="font-normal text-zinc-400">(게임을 켜 둔 시간)</span>
      </summary>
      <ul className="max-h-80 divide-y divide-zinc-800 overflow-y-auto border-t border-zinc-800">
        {records.map((r) => (
          <li key={r.title_norm} className={`flex items-center gap-3 px-4 py-2 text-sm ${r.hidden ? "opacity-50" : ""}`}>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium" title={r.title}>
                {r.title}
              </span>
              <span className="block text-xs text-zinc-400">
                누적 {time(r.total_ms)} · {new Date(r.last_played_at).toLocaleDateString("ko-KR")}
              </span>
            </span>
            <span className="shrink-0 text-right">
              최장 {time(r.longest_ms)}
              {editable && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => hide(r)}
                  aria-label={`${r.title} ${r.hidden ? "다시 기록하기" : "기록에서 빼기"}`}
                  className="block w-full text-right text-xs text-zinc-500 hover:text-white"
                >
                  {r.hidden ? "다시 기록" : "빼기"}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {error && <p className="px-4 py-2 text-sm text-red-400">바꾸지 못했어요. 다시 시도해 주세요.</p>}
    </details>
  );
}
