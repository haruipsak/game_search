"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FEEDBACK_KINDS, MAX_FEEDBACK_LENGTH, type FeedbackKind } from "@/lib/feedbackKinds";

export default function FeedbackForm() {
  const router = useRouter();
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/feedback", { method: "POST", body: JSON.stringify({ kind, message }) });
      const data = await res.json().catch(() => ({}));
      setMsg({ ok: res.ok, text: res.ok ? "보냈어요. 의견 고마워요!" : (data.error ?? "보내지 못했어요.") });
      if (res.ok) {
        setMessage("");
        router.refresh();
      }
    } catch {
      setMsg({ ok: false, text: "서버에 연결하지 못했어요. 다시 시도해 주세요." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div role="group" aria-label="의견 종류" className="flex flex-wrap gap-2">
        {(Object.keys(FEEDBACK_KINDS) as FeedbackKind[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={`rounded-full border px-3 py-1 text-sm ${
              kind === k ? "border-white bg-white text-black" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            {FEEDBACK_KINDS[k]}
          </button>
        ))}
      </div>
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        required
        maxLength={MAX_FEEDBACK_LENGTH}
        rows={6}
        aria-label="내용"
        placeholder={
          kind === "bug" ? "어떤 화면에서 무엇을 했을 때 어떻게 됐는지 적어주세요." : "이런 기능이 있으면 좋겠어요, 이 부분이 불편해요 등 편하게 적어주세요."
        }
        className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
      />
      <div className="flex items-center gap-3">
        <button disabled={busy || !message.trim()} className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-black disabled:opacity-50">
          {busy ? "보내는 중..." : "보내기"}
        </button>
        <span className="text-xs text-zinc-500">
          {message.length}/{MAX_FEEDBACK_LENGTH}
        </span>
      </div>
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>
          {msg.text}
        </p>
      )}
    </form>
  );
}
