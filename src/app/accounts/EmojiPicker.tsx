"use client";

import { useState } from "react";

const EMOJIS: { emoji: string; label: string }[] = [
  { emoji: "🎮", label: "게임패드" },
  { emoji: "🕹️", label: "조이스틱" },
  { emoji: "👾", label: "외계 괴물" },
  { emoji: "🎲", label: "주사위" },
  { emoji: "🏆", label: "트로피" },
  { emoji: "🚀", label: "로켓" },
  { emoji: "🔥", label: "불" },
  { emoji: "👑", label: "왕관" },
  { emoji: "😀", label: "웃는 얼굴" },
  { emoji: "😎", label: "선글라스" },
  { emoji: "🤓", label: "안경" },
  { emoji: "🥳", label: "파티" },
  { emoji: "😴", label: "자는 얼굴" },
  { emoji: "🤯", label: "머리 폭발" },
  { emoji: "🫠", label: "녹는 얼굴" },
  { emoji: "😭", label: "우는 얼굴" },
  { emoji: "🤖", label: "로봇" },
  { emoji: "👻", label: "유령" },
  { emoji: "👽", label: "외계인" },
  { emoji: "💀", label: "해골" },
  { emoji: "🐱", label: "고양이" },
  { emoji: "🐶", label: "강아지" },
  { emoji: "🦊", label: "여우" },
  { emoji: "🐻", label: "곰" },
  { emoji: "🐼", label: "판다" },
  { emoji: "🐰", label: "토끼" },
  { emoji: "🐸", label: "개구리" },
  { emoji: "🐧", label: "펭귄" },
  { emoji: "🦄", label: "유니콘" },
  { emoji: "🐲", label: "용" },
  { emoji: "🍕", label: "피자" },
  { emoji: "🍀", label: "네잎클로버" },
];

const COLORS: { color: string; label: string }[] = [
  { color: "#3f3f46", label: "회색" },
  { color: "#fda4af", label: "분홍" },
  { color: "#fcd34d", label: "노랑" },
  { color: "#86efac", label: "초록" },
  { color: "#7dd3fc", label: "하늘" },
  { color: "#c4b5fd", label: "보라" },
];

/** 사진 대신 쓸 이모지와 배경색 고르기. 고른 뒤 버튼을 눌러야 바뀐다 (올려 둔 사진이 실수로 지워지지 않게) */
export default function EmojiPicker({ busy, onPick }: { busy: boolean; onPick: (emoji: string, color: string) => void }) {
  const [emoji, setEmoji] = useState(EMOJIS[0].emoji);
  const [color, setColor] = useState(COLORS[0].color);

  return (
    <div className="space-y-3 rounded-lg border border-zinc-800 p-3">
      <div role="group" aria-label="이모지" className="grid grid-cols-8 gap-1 sm:max-w-md">
        {EMOJIS.map((e) => (
          <button
            key={e.emoji}
            type="button"
            aria-label={e.label}
            aria-pressed={emoji === e.emoji}
            onClick={() => setEmoji(e.emoji)}
            className={`aspect-square rounded-lg text-xl sm:text-2xl ${
              emoji === e.emoji ? "bg-zinc-700 ring-2 ring-white" : "hover:bg-zinc-800"
            }`}
          >
            {e.emoji}
          </button>
        ))}
      </div>
      <div role="group" aria-label="배경색" className="flex gap-3">
        {COLORS.map((c) => (
          <button
            key={c.color}
            type="button"
            aria-label={c.label}
            aria-pressed={color === c.color}
            onClick={() => setColor(c.color)}
            style={{ backgroundColor: c.color }}
            className={`size-7 rounded-full ${color === c.color ? "ring-2 ring-white ring-offset-2 ring-offset-black" : ""}`}
          />
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span
          style={{ backgroundColor: color }}
          className="flex size-12 shrink-0 items-center justify-center rounded-full text-2xl"
          aria-hidden
        >
          {emoji}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => onPick(emoji, color)}
          className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-black disabled:opacity-50"
        >
          이 이모지로 바꾸기
        </button>
      </div>
    </div>
  );
}
