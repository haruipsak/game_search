"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

const btn = "flex-1 rounded-lg py-2 text-sm font-medium disabled:opacity-50";

export default function WithdrawButton() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = new FormData(e.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth", { method: "POST", body: JSON.stringify({ action: "withdraw", password }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error ?? "탈퇴하지 못했어요.");
      router.push("/login");
      router.refresh();
    } catch {
      setError("서버에 연결하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="text-sm text-red-500 hover:text-red-400 hover:underline"
      >
        가입 탈퇴
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="withdraw-title"
        onClose={() => {
          formRef.current?.reset();
          setError("");
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-100 backdrop:bg-black/70"
      >
        <form ref={formRef} onSubmit={submit} className="space-y-4 p-5">
          <h2 id="withdraw-title" className="text-lg font-semibold">
            정말 탈퇴할까요?
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-400">
            <li>아이디, 프로필, 연결한 게임 계정과 토큰, 게임 목록이 모두 지워지고 되돌릴 수 없어요.</li>
            <li>들어가 있던 그룹에서 빠져요. 내가 만든 그룹은 가장 먼저 들어온 멤버에게 넘어가고, 남은 멤버가 없으면 그룹도 지워져요.</li>
          </ul>
          <input
            name="password"
            type="password"
            placeholder="비밀번호 확인"
            aria-label="비밀번호 확인"
            autoComplete="current-password"
            required
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
          />
          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => dialogRef.current?.close()} className={`${btn} border border-zinc-700`}>
              취소
            </button>
            <button disabled={busy} className={`${btn} bg-red-600 text-white`}>
              {busy ? "처리 중..." : "탈퇴하기"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
