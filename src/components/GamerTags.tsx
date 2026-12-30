"use client";

import { useState } from "react";
import { PLATFORM_INFO } from "./platforms";

export type Tags = Partial<Record<"steam" | "xbox" | "psn" | "nintendo" | "discord", string>>;

export const TAG_FIELDS: { key: keyof Tags; label: string; placeholder: string; color: string }[] = [
  { key: "steam", label: "Steam 친구 코드", placeholder: "예: 123456789", color: PLATFORM_INFO.steam.color },
  { key: "xbox", label: "Xbox 게이머태그", placeholder: "게이머태그", color: PLATFORM_INFO.xbox.color },
  { key: "psn", label: "PSN 온라인 ID", placeholder: "온라인 ID", color: PLATFORM_INFO.psn.color },
  { key: "nintendo", label: "닌텐도 친구 코드", placeholder: "SW-0000-0000-0000", color: PLATFORM_INFO.nintendo.color },
  { key: "discord", label: "Discord 사용자명", placeholder: "사용자명", color: "bg-indigo-600" },
];

/** 같은 그룹 사람에게 보이는 친구 추가 정보. 누르면 복사 */
export default function GamerTags({ tags, compact }: { tags: Tags; compact?: boolean }) {
  const [copied, setCopied] = useState<string | null>(null);
  const items = TAG_FIELDS.filter((f) => tags[f.key]);
  if (items.length === 0) return null;

  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    } catch {
      /* 복사가 막힌 브라우저에서는 값을 직접 선택해서 복사 */
    }
  }

  return (
    <ul className={`flex flex-wrap gap-1.5 ${compact ? "text-xs" : "text-sm"}`}>
      {items.map((f) => {
        const value = tags[f.key]!;
        const badge = <span className={`${f.color} rounded px-1.5 py-0.5 text-[10px] font-semibold text-white`}>{f.label}</span>;
        return (
          <li key={f.key}>
            <button
              type="button"
              onClick={() => copy(f.key, value)}
              title="눌러서 복사"
              className="flex items-center gap-1.5 rounded-md border border-zinc-700 px-2 py-1 hover:border-zinc-500"
            >
              {badge}
              <span className="select-all font-mono text-zinc-200">{value}</span>
              <span className="text-[10px] text-zinc-500">{copied === f.key ? "복사됨" : "복사"}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
