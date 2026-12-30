"use client";

import { useState } from "react";

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2";
const btn = "w-full rounded-lg bg-white py-2 font-medium text-black disabled:opacity-50";

export default function ForgotForm() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth", { method: "POST", body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;
      setError(data.error ?? "오류가 발생했습니다.");
    } catch {
      setError("서버에 연결하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
    return null;
  }

  if (step === "done") {
    return (
      <p role="status" className="text-center text-sm text-green-400">
        비밀번호를 바꿨어요. 아이디 <b>{username}</b> 와 새 비밀번호로 로그인해 주세요.
      </p>
    );
  }

  if (step === "code") {
    return (
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const data = await call({ action: "resetPassword", email, code: fd.get("code"), password: fd.get("password") });
          if (!data) return;
          setUsername(data.username);
          setStep("done");
        }}
      >
        <p className="text-sm text-zinc-400">
          {email} 이 등록된 주소라면 인증번호를 보냈어요. 15분 안에 입력해 주세요. 안 보이면 스팸함도 확인해 주세요.
        </p>
        <input
          key="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          placeholder="인증번호 6자리"
          aria-label="인증번호"
          className={input}
        />
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          placeholder="새 비밀번호 (8자 이상)"
          aria-label="새 비밀번호"
          className={input}
        />
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <button disabled={busy} className={btn}>
          {busy ? "처리 중..." : "비밀번호 바꾸기"}
        </button>
        <button type="button" onClick={() => setStep("email")} className="w-full text-sm text-zinc-400 hover:text-white">
          인증번호 다시 받기
        </button>
      </form>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await call({ action: "requestReset", email })) setStep("code");
      }}
    >
      <p className="text-sm text-zinc-400">설정에서 등록해 둔 이메일로 아이디와 인증번호를 보내드려요. 메일은 1분에 한 번만 받을 수 있어요.</p>
      <input
        key="email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="email"
        required
        placeholder="등록한 이메일"
        aria-label="등록한 이메일"
        className={input}
      />
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      <button disabled={busy} className={btn}>
        {busy ? "처리 중..." : "인증번호 받기"}
      </button>
    </form>
  );
}
