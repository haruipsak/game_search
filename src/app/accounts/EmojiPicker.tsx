"use client";

import { useState } from "react";
import type { AvatarArt } from "./avatarImage";

type Choice = { label: string; art: AvatarArt };

const EMOJIS: Choice[] = [
  { label: "게임패드", art: { emoji: "🎮" } },
  { label: "조이스틱", art: { emoji: "🕹️" } },
  { label: "외계 괴물", art: { emoji: "👾" } },
  { label: "주사위", art: { emoji: "🎲" } },
  { label: "트로피", art: { emoji: "🏆" } },
  { label: "로켓", art: { emoji: "🚀" } },
  { label: "불", art: { emoji: "🔥" } },
  { label: "왕관", art: { emoji: "👑" } },
  { label: "웃는 얼굴", art: { emoji: "😀" } },
  { label: "선글라스", art: { emoji: "😎" } },
  { label: "안경", art: { emoji: "🤓" } },
  { label: "파티", art: { emoji: "🥳" } },
  { label: "자는 얼굴", art: { emoji: "😴" } },
  { label: "머리 폭발", art: { emoji: "🤯" } },
  { label: "녹는 얼굴", art: { emoji: "🫠" } },
  { label: "우는 얼굴", art: { emoji: "😭" } },
  { label: "로봇", art: { emoji: "🤖" } },
  { label: "유령", art: { emoji: "👻" } },
  { label: "외계인", art: { emoji: "👽" } },
  { label: "해골", art: { emoji: "💀" } },
  { label: "고양이", art: { emoji: "🐱" } },
  { label: "강아지", art: { emoji: "🐶" } },
  { label: "여우", art: { emoji: "🦊" } },
  { label: "곰", art: { emoji: "🐻" } },
  { label: "판다", art: { emoji: "🐼" } },
  { label: "토끼", art: { emoji: "🐰" } },
  { label: "개구리", art: { emoji: "🐸" } },
  { label: "펭귄", art: { emoji: "🐧" } },
  { label: "유니콘", art: { emoji: "🦄" } },
  { label: "용", art: { emoji: "🐲" } },
  { label: "피자", art: { emoji: "🍕" } },
  { label: "네잎클로버", art: { emoji: "🍀" } },
];

/** Blobmoji 그림 (Apache 2.0, 출처와 라이선스는 public/blobmoji 참고) */
const BLOBS: Choice[] = [
  { label: "웃는 얼굴", art: { src: "/blobmoji/1f600.svg" } },
  { label: "눈물 나게 웃는 얼굴", art: { src: "/blobmoji/1f602.svg" } },
  { label: "미소", art: { src: "/blobmoji/1f60a.svg" } },
  { label: "메롱", art: { src: "/blobmoji/1f60b.svg" } },
  { label: "윙크 메롱", art: { src: "/blobmoji/1f61c.svg" } },
  { label: "하트 눈", art: { src: "/blobmoji/1f60d.svg" } },
  { label: "선글라스", art: { src: "/blobmoji/1f60e.svg" } },
  { label: "안경", art: { src: "/blobmoji/1f913.svg" } },
  { label: "생각 중", art: { src: "/blobmoji/1f914.svg" } },
  { label: "파티", art: { src: "/blobmoji/1f973.svg" } },
  { label: "자는 얼굴", art: { src: "/blobmoji/1f634.svg" } },
  { label: "글썽이는 얼굴", art: { src: "/blobmoji/1f97a.svg" } },
  { label: "우는 얼굴", art: { src: "/blobmoji/1f62d.svg" } },
  { label: "놀란 얼굴", art: { src: "/blobmoji/1f631.svg" } },
  { label: "머리 폭발", art: { src: "/blobmoji/1f92f.svg" } },
  { label: "화난 얼굴", art: { src: "/blobmoji/1f621.svg" } },
  { label: "유령", art: { src: "/blobmoji/1f47b.svg" } },
  { label: "고양이", art: { src: "/blobmoji/1f431.svg" } },
  { label: "강아지", art: { src: "/blobmoji/1f436.svg" } },
  { label: "여우", art: { src: "/blobmoji/1f98a.svg" } },
  { label: "곰", art: { src: "/blobmoji/1f43b.svg" } },
  { label: "판다", art: { src: "/blobmoji/1f43c.svg" } },
  { label: "토끼", art: { src: "/blobmoji/1f430.svg" } },
  { label: "호랑이", art: { src: "/blobmoji/1f42f.svg" } },
  { label: "사자", art: { src: "/blobmoji/1f981.svg" } },
  { label: "돼지", art: { src: "/blobmoji/1f437.svg" } },
  { label: "개구리", art: { src: "/blobmoji/1f438.svg" } },
  { label: "펭귄", art: { src: "/blobmoji/1f427.svg" } },
  { label: "거북이", art: { src: "/blobmoji/1f422.svg" } },
  { label: "문어", art: { src: "/blobmoji/1f419.svg" } },
  { label: "유니콘", art: { src: "/blobmoji/1f984.svg" } },
  { label: "용", art: { src: "/blobmoji/1f432.svg" } },
];

const TABS = [
  { name: "블롭", choices: BLOBS },
  { name: "이모지", choices: EMOJIS },
];

const COLORS: { color: string; label: string }[] = [
  { color: "#3f3f46", label: "회색" },
  { color: "#fda4af", label: "분홍" },
  { color: "#fcd34d", label: "노랑" },
  { color: "#86efac", label: "초록" },
  { color: "#7dd3fc", label: "하늘" },
  { color: "#c4b5fd", label: "보라" },
];

function Art({ art, className }: { art: AvatarArt; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return "src" in art ? <img src={art.src} alt="" className={className} /> : <>{art.emoji}</>;
}

/** 사진 대신 쓸 이모지와 배경색 고르기. 고른 뒤 버튼을 눌러야 바뀐다 (올려 둔 사진이 실수로 지워지지 않게) */
export default function EmojiPicker({ busy, onPick }: { busy: boolean; onPick: (art: AvatarArt, color: string) => void }) {
  const [tab, setTab] = useState(TABS[0]);
  const [choice, setChoice] = useState(TABS[0].choices[0]);
  const [color, setColor] = useState(COLORS[0].color);

  return (
    <div className="space-y-3 rounded-lg border border-zinc-800 p-3">
      <div role="group" aria-label="이모지 종류" className="flex gap-1">
        {TABS.map((t) => (
          <button
            key={t.name}
            type="button"
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t);
              setChoice(t.choices[0]);
            }}
            className={`rounded-md px-3 py-1 text-sm ${tab === t ? "bg-white text-black" : "text-zinc-400 hover:text-white"}`}
          >
            {t.name}
          </button>
        ))}
      </div>
      <div role="group" aria-label={tab.name} className="grid grid-cols-8 gap-1 sm:max-w-md">
        {tab.choices.map((c) => (
          <button
            key={c.label}
            type="button"
            aria-label={c.label}
            aria-pressed={choice === c}
            onClick={() => setChoice(c)}
            className={`flex aspect-square items-center justify-center rounded-lg text-xl sm:text-2xl ${
              choice === c ? "bg-zinc-700 ring-2 ring-white" : "hover:bg-zinc-800"
            }`}
          >
            <Art art={c.art} className="size-4/5" />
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
          <Art art={choice.art} className="size-3/4" />
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => onPick(choice.art, color)}
          className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-black disabled:opacity-50"
        >
          이 이모지로 바꾸기
        </button>
      </div>
      {tab.choices === BLOBS && (
        <p className="text-xs text-zinc-500">
          그림:{" "}
          <a href="https://github.com/C1710/blobmoji" target="_blank" rel="noreferrer" className="underline">
            Blobmoji
          </a>{" "}
          (
          <a href="/blobmoji/LICENSE.txt" target="_blank" rel="noreferrer" className="underline">
            Apache 2.0
          </a>
          )
        </p>
      )}
    </div>
  );
}
