"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/auth", { method: "POST", body: JSON.stringify({ action: mode, ...form }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "오류가 발생했습니다.");
    router.push("/");
    router.refresh();
  }

  const input = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2";

  return (
    <div className="mx-auto mt-16 max-w-sm space-y-6">
      <h1 className="text-center text-2xl font-bold">🎮 Game Search</h1>
      <div className="flex rounded-lg border border-zinc-800 p-1">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`flex-1 rounded-md py-1.5 text-sm ${mode === m ? "bg-white text-black" : "text-zinc-400"}`}
          >
            {m === "login" ? "로그인" : "회원가입"}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-3">
        <input name="username" placeholder="아이디" autoComplete="username" required className={input} />
        <input
          name="password"
          type="password"
          placeholder="비밀번호 (8자 이상)"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
          className={input}
        />
        {mode === "register" && (
          <>
            <input name="displayName" placeholder="표시 이름 (친구들에게 보일 이름)" className={input} />
            <input name="inviteCode" placeholder="초대코드 (첫 가입자는 비워도 됨)" className={input} />
          </>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-white py-2 font-medium text-black disabled:opacity-50">
          {busy ? "처리 중..." : mode === "login" ? "로그인" : "가입하기"}
        </button>
      </form>
    </div>
  );
}
