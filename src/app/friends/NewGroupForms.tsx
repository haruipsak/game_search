"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
const btn = "shrink-0 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-black disabled:opacity-50";

/** 그룹 만들기 / 초대코드로 참여. 성공하면 그 그룹 화면으로 간다 */
export default function NewGroupForms() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>, action: "create" | "join") {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/groups", { method: "POST", body: JSON.stringify({ action, ...fields }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return router.push(`/friends/group/${data.id}`);
      setError(data.error ?? "실패했어요.");
    } catch {
      setError("서버에 연결하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <form className="flex gap-2 rounded-xl border border-zinc-800 p-3" onSubmit={(e) => submit(e, "create")}>
          <input name="name" required maxLength={30} placeholder="새 그룹 이름 (예: 대학 동기)" aria-label="새 그룹 이름" className={input} />
          <button disabled={busy} className={btn}>
            만들기
          </button>
        </form>
        <form className="flex gap-2 rounded-xl border border-zinc-800 p-3" onSubmit={(e) => submit(e, "join")}>
          <input
            name="code"
            required
            placeholder="다른 그룹 초대코드"
            aria-label="다른 그룹 초대코드"
            autoComplete="off"
            className={`${input} uppercase`}
          />
          <button disabled={busy} className={btn}>
            참여
          </button>
        </form>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
