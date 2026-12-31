"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import EmailInput from "@/components/EmailInput";
import PasswordInput from "@/components/PasswordInput";

const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";
const primary = `${btn} bg-white text-black`;
const secondary = `${btn} border border-zinc-700 text-zinc-300`;

/**
 * 비밀번호 찾기에 쓸 이메일 등록·변경·삭제.
 * 이메일과 비밀번호를 한 화면에 두면 브라우저가 로그인 창으로 보고 저장된 아이디를 띄워서, 단계를 나눠 하나씩 묻는다
 */
type Step = "idle" | "email" | "password" | "code" | "remove";

export default function EmailForm({ email }: { email: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(email ? "idle" : "email");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function go(next: Step) {
    setStep(next);
    setMsg(null);
  }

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

  async function submitPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = new FormData(e.currentTarget).get("confirm");
    if (step === "remove") {
      if (!(await call({ action: "remove", password }, "이메일을 지웠어요."))) return;
      setAddress("");
      setStep("email");
      router.refresh();
    } else if (await call({ action: "send", email: address, password }, "인증번호를 보냈어요. 안 보이면 스팸함도 확인해 주세요.")) {
      setStep("code");
    }
  }

  async function submitCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (await call({ action: "verify", code: new FormData(e.currentTarget).get("code") }, "이메일을 등록했어요.")) {
      setAddress("");
      setStep("idle");
      router.refresh();
    }
  }

  return (
    <section id="email" className="scroll-mt-20 space-y-3 rounded-xl border border-zinc-800 p-4">
      <div>
        <h2 className="text-lg font-semibold">비밀번호 찾기 이메일</h2>
        <p className="text-sm text-zinc-400">비밀번호를 잊었을 때 인증번호를 받을 주소예요. 다른 사람에게 보이지 않고, 비밀번호 찾기에만 써요.</p>
      </div>

      {step === "idle" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-1 break-all">{email}</span>
          <button type="button" onClick={() => go("email")} className={secondary}>
            변경
          </button>
          <button type="button" onClick={() => go("remove")} className={`${btn} text-red-400`}>
            지우기
          </button>
        </div>
      )}

      {step === "email" && (
        <form
          className="max-w-sm space-y-2 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            go("password");
          }}
        >
          <EmailInput value={address} onChange={setAddress} label={email ? "새 이메일 주소" : "이메일 주소"} />
          <div className="flex gap-2">
            <button className={primary}>다음</button>
            {email && (
              <button type="button" onClick={() => go("idle")} className={secondary}>
                취소
              </button>
            )}
          </div>
        </form>
      )}

      {(step === "password" || step === "remove") && (
        <form key={step} onSubmit={submitPassword} className="max-w-sm space-y-2">
          <p className="text-sm break-all text-zinc-300">
            {step === "remove"
              ? `${email} 을 지울까요? 비밀번호를 잊으면 찾을 수 없게 돼요. 지우려면 같겜 비밀번호를 입력해 주세요.`
              : `${address} 로 인증번호를 보낼게요. 본인 확인을 위해 같겜 비밀번호를 입력해 주세요.`}
          </p>
          <PasswordInput
            name="confirm"
            // 저장된 다른 아이디·비밀번호 목록이 뜨지 않게 한다. off 는 브라우저가 비밀번호 칸에서 무시한다
            autoComplete="one-time-code"
            data-1p-ignore
            data-lpignore="true"
            data-bwignore
            placeholder="같겜 비밀번호"
            aria-label="같겜 비밀번호"
            required
            autoFocus
          />
          <div className="flex gap-2">
            <button disabled={busy} className={step === "remove" ? `${btn} bg-red-600 text-white` : primary}>
              {busy ? "처리 중..." : step === "remove" ? "이메일 지우기" : "인증번호 받기"}
            </button>
            <button type="button" disabled={busy} onClick={() => go(step === "remove" ? "idle" : "email")} className={secondary}>
              {step === "remove" ? "취소" : "이전"}
            </button>
          </div>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={submitCode} className="space-y-2">
          <p className="text-sm break-all text-zinc-300">{address} 로 보낸 6자리 번호를 5분 안에 입력해 주세요.</p>
          <div className="flex flex-wrap gap-2">
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
              placeholder="인증번호 6자리"
              aria-label="인증번호"
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
            />
            <button disabled={busy} className={primary}>
              확인
            </button>
            <button type="button" disabled={busy} onClick={() => go("email")} className={secondary}>
              다시 입력
            </button>
          </div>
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
