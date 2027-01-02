"use client";

import Logo from "@/components/Logo";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ConsentDialog from "./ConsentDialog";
import SiteNotice from "./SiteNotice";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [agreed, setAgreed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  /** 회원가입은 개인정보 안내에 동의한 뒤에만 열린다 */
  function selectMode(m: "login" | "register") {
    if (m === "register" && !agreed) return setAsking(true);
    setMode(m);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/auth", { method: "POST", body: JSON.stringify({ action: mode, ...form }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "오류가 발생했습니다.");
    // 처음 가입한 사람에게는 가이드를 먼저 보여준다
    router.push(mode === "register" ? "/guide?welcome=1" : "/");
    router.refresh();
  }

  const input = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2";

  return (
    <div className="mx-auto mt-16 max-w-sm space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="flex flex-col items-center gap-3 pb-1 text-3xl leading-none font-bold">
          <Logo size={96} />
          같겜
        </h1>
        <p className="text-sm text-zinc-400">친구랑 같이 할 게임, 이미 다 갖고 있을지도?</p>
      </div>
      <div className="flex rounded-lg border border-zinc-800 p-1">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            onClick={() => selectMode(m)}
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
            <input name="inviteCode" placeholder="그룹 초대코드 (친구에게 받은 코드)" className={input} />
          </>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-white py-2 font-medium text-black disabled:opacity-50">
          {busy ? "처리 중..." : mode === "login" ? "로그인" : "가입하기"}
        </button>
      </form>
      {mode === "login" && (
        <p className="text-center text-sm">
          <Link href="/forgot" className="text-zinc-400 hover:text-white">
            비밀번호를 잊었어요
          </Link>
        </p>
      )}
      <p className="flex flex-wrap justify-center gap-x-3 gap-y-2 text-sm">
        <SiteNotice />
        <span className="text-zinc-600" aria-hidden>·</span>
        <Link href="/guide" className="text-zinc-400 hover:text-white">
          무엇을 할 수 있나요?
        </Link>
      </p>
      {asking && (
        <ConsentDialog
          onAgree={() => {
            setAgreed(true);
            setAsking(false);
            setMode("register");
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
}
