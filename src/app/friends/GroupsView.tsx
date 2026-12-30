"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MyGroup } from "@/lib/groups";

const input = "rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";

export default function GroupsView({ groups, userId }: { groups: MyGroup[]; userId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function call(body: Record<string, unknown>, okText: string) {
    setBusy(true);
    const res = await fetch("/api/groups", { method: "POST", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg({ ok: res.ok, text: res.ok ? okText : (data.error ?? "실패했어요.") });
    router.refresh();
    return res.ok;
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setMsg({ ok: true, text: `초대코드 ${code} 를 복사했어요.` });
    } catch {
      setMsg({ ok: false, text: "복사하지 못했어요. 코드를 직접 선택해서 복사해 주세요." });
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <form
          className="flex gap-2 rounded-xl border border-zinc-800 p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await call({ action: "create", name: new FormData(form).get("name") }, "그룹을 만들었어요.")) form.reset();
          }}
        >
          <input name="name" required maxLength={30} placeholder="새 그룹 이름 (예: 대학 동기)" className={`${input} w-full`} />
          <button disabled={busy} className={`${btn} shrink-0 bg-white text-black`}>
            만들기
          </button>
        </form>
        <form
          className="flex gap-2 rounded-xl border border-zinc-800 p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await call({ action: "join", code: new FormData(form).get("code") }, "그룹에 들어갔어요.")) form.reset();
          }}
        >
          <input name="code" required placeholder="다른 그룹 초대코드" autoComplete="off" className={`${input} w-full uppercase`} />
          <button disabled={busy} className={`${btn} shrink-0 bg-white text-black`}>
            참여
          </button>
        </form>
      </div>

      {msg && <p className={`text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}

      {groups.length === 0 && (
        <p className="py-10 text-center text-zinc-400">
          아직 속한 그룹이 없어요. 그룹을 만들어서 초대코드를 친구에게 알려주거나, 받은 코드로 참여하세요.
        </p>
      )}

      {groups.map((g) => (
        <section key={g.id} className="space-y-3 rounded-xl border border-zinc-800 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{g.name}</h2>
            <span className="text-sm text-zinc-400">· {g.members.length}명</span>
            <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
              <span className="text-zinc-400">초대코드</span>
              <code className="rounded bg-zinc-800 px-2 py-1 font-mono tracking-wider">{g.invite_code}</code>
              <button disabled={busy} onClick={() => copy(g.invite_code)} className={`${btn} border border-zinc-700`}>
                복사
              </button>
              {g.is_owner && (
                <button
                  disabled={busy}
                  onClick={() =>
                    confirm("초대코드를 새로 만들까요? 예전 코드로는 더 이상 가입하거나 참여할 수 없어요.") &&
                    call({ action: "regenerate", groupId: g.id }, "초대코드를 새로 만들었어요.")
                  }
                  className={`${btn} border border-zinc-700 text-zinc-300`}
                >
                  코드 재발급
                </button>
              )}
              <button
                disabled={busy}
                onClick={() =>
                  confirm(
                    g.members.length === 1
                      ? `'${g.name}' 그룹에서 나가면 그룹이 삭제돼요. 나갈까요?`
                      : `'${g.name}' 그룹에서 나갈까요? 이 그룹 사람들과는 서로 라이브러리가 안 보이게 돼요.`,
                  ) && call({ action: "leave", groupId: g.id }, "그룹에서 나왔어요.")
                }
                className={`${btn} border border-zinc-700 text-zinc-400 hover:text-red-400`}
              >
                나가기
              </button>
            </div>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.members.map((m) => {
              const me = m.id === userId;
              const visible = !!m.is_public || me;
              const card = (
                <div className="rounded-lg border border-zinc-800 p-3 hover:border-zinc-600">
                  <p className="font-medium">
                    {m.display_name} {me && <span className="text-xs text-zinc-400">(나)</span>}
                  </p>
                  <p className="text-sm text-zinc-400">{visible ? `게임 ${m.game_count}개` : "비공개"}</p>
                </div>
              );
              return (
                <li key={m.id}>{visible ? <Link href={me ? "/" : `/friends/${m.id}`}>{card}</Link> : card}</li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
