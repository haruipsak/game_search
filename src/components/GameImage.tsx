"use client";

import { useState } from "react";

/** 게임 그림. 주소가 없거나 그림이 깨지면 게임 이름을 대신 보여준다. 크기는 감싸는 쪽에서 정한다 */
export default function GameImage({ src, title, small = false }: { src: string | null | undefined; title: string; small?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || broken === src) {
    return small ? (
      <span aria-hidden className="flex h-full w-full items-center justify-center text-base">
        🎮
      </span>
    ) : (
      <span className="flex h-full w-full items-center justify-center px-2 text-center text-xs text-zinc-500">{title}</span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      // 화면이 준비되기 전에 이미 깨진 그림은 onError 가 오지 않아서 직접 확인한다
      ref={(el) => {
        if (el?.complete && el.naturalWidth === 0 && el.currentSrc) setBroken(src);
      }}
      onError={() => setBroken(src)}
      className="h-full w-full object-cover"
    />
  );
}
