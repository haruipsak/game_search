"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const input = "rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";

/** 비밀번호 찾기에 쓸 이메일 등록·변경·삭제 */
export default function EmailForm({ email }: { email: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function call(body: Record<string, unknown>, okText: string): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/me/email", { method: "POST", body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      setMsg({ ok: res.ok, text: res.ok ? okText : (data.error ?? "실패했어요.") });
      return res.ok;
    } catch {
      setMsg({ ok: false, text: "서버에 연결하지 못했어요. 다시 시도해 주세요." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(e.currentTarget));
    if (await call({ action: "send", email, password }, "인증번호를 보냈어요. 안 보이면 스팸함도 확인해 주세요.")) setSentTo(String(email));
  }

  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await call({ action: "verify", code: new FormData(e.currentTarget).get("code") }, "이메일을 등록했어요.")) {
      setSentTo(null);
      setEditing(false);
      router.refresh();
    }
  }

  async function remove(e: React.MouseEvent<HTMLButtonElement>) {
    const password = new FormData(e.currentTarget.form!).get("password");
    if (!password) return setMsg({ ok: false, text: "비밀번호를 입력해 주세요." });
    if (!confirm("등록한 이메일을 지울까요? 비밀번호를 잊으면 찾을 수 없게 돼요.")) return;
    if (await call({ action: "remove", password }, "이메일을 지웠어요.")) {
      setEditing(false);
      router.refresh();
    }
  }

  return (
    <section id="email" className="scroll-mt-20 space-y-3 rounded-xl border border-zinc-800 p-4">
      <div>
        <h2 className="text-lg font-semibold">비밀번호 찾기 이메일</h2>
        <p className="text-sm text-zinc-400">비밀번호를 잊었을 때 인증번호를 받을 주소예요. 다른 사람에게 보이지 않고, 비밀번호 찾기에만 써요.</p>
      </div>
      {sentTo ? (
        <form onSubmit={verify} className="space-y-2">
          <p className="text-sm text-zinc-300">{sentTo} 로 보낸 6자리 번호를 15분 안에 입력해 주세요.</p>
          <div className="flex flex-wrap gap-2">
            <input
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
            <button disabled={busy} className={`${btn} bg-white text-black`}>
              확인
            </button>
            <button type="button" onClick={() => setSentTo(null)} className={`${btn} border border-zinc-700 text-zinc-300`}>
              다시 입력
            </button>
          </div>
        </form>
      ) : email && !editing ? (
        <p className="flex flex-wrap items-center gap-3 text-sm">
          <span className="break-all">{email}</span>
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setMsg(null);
            }}
            className={`${btn} border border-zinc-700 text-zinc-300`}
          >
            변경 또는 삭제
          </button>
        </p>
      ) : (
        <form onSubmit={send} className="flex flex-wrap gap-2">
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder={email ? "새 이메일 주소" : "이메일 주소"}
            aria-label="이메일 주소"
            className={input}
          />
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="현재 비밀번호"
            aria-label="현재 비밀번호"
            className={input}
          />
          <button disabled={busy} className={`${btn} bg-white text-black`}>
            {busy ? "처리 중..." : "인증번호 받기"}
          </button>
          {email && (
            <>
              <button type="button" disabled={busy} onClick={remove} className={`${btn} text-red-400`}>
                이메일 지우기
              </button>
              <button type="button" onClick={() => setEditing(false)} className={`${btn} border border-zinc-700 text-zinc-300`}>
                취소
              </button>
            </>
          )}
        </form>
      )}
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
