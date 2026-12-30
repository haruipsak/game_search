"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PasswordInput from "@/components/PasswordInput";

export default function SettingsForm({ displayName, isPublic }: { displayName: string; isPublic: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(body: Record<string, unknown>) {
    const res = await fetch("/api/me", { method: "PATCH", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setMsg({ ok: res.ok, text: res.ok ? "저장했어요." : data.error ?? "실패" });
    if (res.ok && body.newPassword) {
      router.push("/login");
    }
    router.refresh();
    return res.ok;
  }

  const input = "rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
  const btn = "rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-black";

  return (
    <section className="space-y-4 rounded-xl border border-zinc-800 p-4">
      <h2 className="text-lg font-semibold">내 설정</h2>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save({ displayName: new FormData(e.currentTarget).get("displayName") });
        }}
      >
        <input name="displayName" defaultValue={displayName} placeholder="표시 이름" className={input} />
        <button className={btn}>이름 변경</button>
      </form>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" defaultChecked={isPublic} onChange={(e) => save({ isPublic: e.target.checked })} />
        같은 그룹 사람들에게 내 라이브러리 공개
      </label>
      <form
        className="max-w-sm space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          if (fd.get("newPassword") !== fd.get("confirmPassword")) {
            setMsg({ ok: false, text: "새 비밀번호가 서로 달라요. 다시 확인해 주세요." });
            return;
          }
          save({ currentPassword: fd.get("currentPassword"), newPassword: fd.get("newPassword") });
        }}
      >
        <PasswordInput
          name="currentPassword"
          autoComplete="current-password"
          placeholder="현재 비밀번호"
          aria-label="현재 비밀번호"
          required
        />
        <PasswordInput
          name="newPassword"
          autoComplete="new-password"
          placeholder="새 비밀번호 (8자 이상)"
          aria-label="새 비밀번호"
          minLength={8}
          required
        />
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="새 비밀번호 확인"
          aria-label="새 비밀번호 확인"
          minLength={8}
          required
        />
        <button className={btn}>비밀번호 변경</button>
      </form>
      {msg && <p className={`text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
    </section>
  );
}
