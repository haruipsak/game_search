"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import GameSearchInput, { type Suggestion } from "@/components/GameSearchInput";

async function suggest(q: string, signal: AbortSignal): Promise<Suggestion[]> {
  const res = await fetch(`/api/games/suggest?q=${encodeURIComponent(q)}`, { signal });
  return res.ok ? (await res.json()).items : [];
}

export default function SearchForm({ q }: { q: string }) {
  const router = useRouter();
  const [value, setValue] = useState(q);
  return (
    <form className="flex gap-2">
      <GameSearchInput
        name="q"
        value={value}
        onChange={setValue}
        suggest={suggest}
        onPick={(s) => {
          setValue(s.title);
          router.push(`/search?q=${encodeURIComponent(s.title)}`);
        }}
        autoFocus
        placeholder="예: 엘든 링, Stardew"
        className="w-full max-w-md"
      />
      <button className="shrink-0 rounded-lg bg-white px-4 font-medium text-black">검색</button>
    </form>
  );
}
