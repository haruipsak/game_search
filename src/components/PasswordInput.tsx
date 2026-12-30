"use client";

import { useState } from "react";

/** 눈 모양 버튼으로 입력한 값을 보이거나 가릴 수 있는 비밀번호 입력칸 */
export default function PasswordInput(props: Omit<React.ComponentProps<"input">, "type" | "className">) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={shown ? "text" : "password"}
        // 보이는 상태에서 첫 글자가 대문자로 바뀌거나 맞춤법 검사로 넘어가지 않게
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        // Edge 가 자체로 보여주는 눈 버튼은 숨긴다 (두 개로 보임)
        className="w-full rounded-lg border border-zinc-700 bg-zinc-900 py-2 pl-3 pr-11 text-sm [&::-ms-reveal]:hidden"
      />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={`${props["aria-label"] ?? "비밀번호"} 표시`}
        aria-pressed={shown}
        title={shown ? "비밀번호 숨기기" : "비밀번호 표시"}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-zinc-400 hover:text-white"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {!shown && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}
