"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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
        className="flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          save({ currentPassword: fd.get("currentPassword"), newPassword: fd.get("newPassword") });
        }}
      >
        <input name="currentPassword" type="password" placeholder="현재 비밀번호" required className={input} />
        <input name="newPassword" type="password" placeholder="새 비밀번호 (8자 이상)" required className={input} />
        <button className={btn}>비밀번호 변경</button>
      </form>
      {msg && <p className={`text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
    </section>
  );
}
