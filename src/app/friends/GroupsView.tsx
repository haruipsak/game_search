"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MyGroup } from "@/lib/groups";
import Avatar from "@/components/Avatar";
import GamerTags from "@/components/GamerTags";
import { copyText } from "@/lib/clipboard";

/** 그룹을 만든 사람이 그룹원에게 줄 수 있는 권한 */
const PERMS = [
  { key: "discord", field: "can_manage_discord", label: "Discord 링크 변경" },
  { key: "kick", field: "can_kick", label: "멤버 내보내기" },
] as const;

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
    if (await copyText(code)) {
      setMsg({ ok: true, text: `초대코드 ${code} 를 복사했어요.` });
    } else {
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
            {g.discord_invite && (
              <a
                href={g.discord_invite}
                target="_blank"
                rel="noreferrer noopener"
                className={`${btn} bg-indigo-600 text-white hover:bg-indigo-500`}
              >
                Discord 서버 참가
              </a>
            )}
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

          {g.can_edit_discord && (
            <details className="text-sm">
              <summary className="cursor-pointer text-zinc-400">
                {g.discord_invite ? "Discord 서버 링크 바꾸기" : "+ 그룹 Discord 서버 등록"}
              </summary>
              <form
                className="mt-2 flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const invite = String(new FormData(e.currentTarget).get("invite") ?? "");
                  call({ action: "discord", groupId: g.id, invite }, invite.trim() ? "Discord 서버를 등록했어요." : "Discord 서버 링크를 지웠어요.");
                }}
              >
                <input
                  name="invite"
                  defaultValue={g.discord_invite ?? ""}
                  maxLength={100}
                  placeholder="https://discord.gg/... (비우고 저장하면 삭제)"
                  autoComplete="off"
                  className={`${input} min-w-0 flex-1`}
                />
                <button disabled={busy} className={`${btn} shrink-0 bg-white text-black`}>
                  저장
                </button>
              </form>
              <p className="mt-1 text-xs text-zinc-500">
                Discord에서 초대 링크를 만들 때 만료 기간을 &apos;영구&apos;로 해야 계속 쓸 수 있어요. 그룹 멤버에게만 보여요.
              </p>
            </details>
          )}

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.members.map((m) => {
              const me = m.id === userId;
              const visible = !!m.is_public || me;
              // 카드 안에 복사 버튼이 있어서 카드 전체가 아니라 이름 줄만 링크로 둔다
              return (
                <li key={m.id} className="space-y-2 rounded-lg border border-zinc-800 p-3">
                  <Link href={me ? "/" : `/friends/${m.id}`} className="group flex items-center gap-2.5">
                    <Avatar userId={m.id} name={m.display_name} updatedAt={m.avatar_updated_at} size={36} />
                    <div className="min-w-0">
                      <p className="truncate font-medium group-hover:underline">
                        {m.display_name} {me && <span className="text-xs text-zinc-400">(나)</span>}
                        {m.is_owner && <span className="ml-1 rounded bg-zinc-700 px-1 py-0.5 text-[10px] text-zinc-200">만든 사람</span>}
                        {m.can_manage_discord && (
                          <span className="ml-1 rounded bg-indigo-600/70 px-1 py-0.5 text-[10px] text-white">Discord 관리</span>
                        )}
                        {m.can_kick && (
                          <span className="ml-1 rounded bg-amber-600/70 px-1 py-0.5 text-[10px] text-white">멤버 관리</span>
                        )}
                      </p>
                      <p className="text-xs text-zinc-400">{visible ? `게임 ${m.game_count}개` : "라이브러리 비공개"}</p>
                    </div>
                  </Link>
                  {m.bio && <p className="line-clamp-2 text-sm text-zinc-300">{m.bio}</p>}
                  <GamerTags tags={m.gamer_tags} compact />
                  {g.is_owner && !m.is_owner && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400">
                      {PERMS.map((p) => (
                        <label key={p.key} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={m[p.field]}
                            onChange={(e) =>
                              call(
                                { action: "perm", groupId: g.id, userId: m.id, perm: p.key, allow: e.target.checked },
                                e.target.checked
                                  ? `${m.display_name}님에게 '${p.label}' 권한을 줬어요.`
                                  : `${m.display_name}님의 '${p.label}' 권한을 뺐어요.`,
                              )
                            }
                          />
                          {p.label}
                        </label>
                      ))}
                    </div>
                  )}
                  {g.kickable_ids.includes(m.id) && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        confirm(
                          `${m.display_name}님을 '${g.name}' 그룹에서 내보낼까요?\n내보낸 사람은 이 그룹 초대코드로 다시 들어올 수 없어요.`,
                        ) && call({ action: "kick", groupId: g.id, userId: m.id }, `${m.display_name}님을 내보냈어요.`)
                      }
                      className="text-xs text-zinc-500 hover:text-red-400"
                    >
                      그룹에서 내보내기
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {g.bans.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-zinc-400">내보낸 사람 ({g.bans.length})</summary>
              <ul className="mt-2 space-y-1">
                {g.bans.map((b) => (
                  <li key={b.id} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-zinc-900">
                    <span>{b.display_name}</span>
                    <span className="text-xs text-zinc-500">{new Date(b.banned_at).toLocaleDateString("ko-KR")}</span>
                    <button
                      disabled={busy}
                      onClick={() =>
                        call({ action: "unban", groupId: g.id, userId: b.id }, `${b.display_name}님의 차단을 풀었어요. 초대코드로 다시 들어올 수 있어요.`)
                      }
                      className="ml-auto text-xs text-zinc-400 hover:text-white"
                    >
                      차단 해제
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      ))}
    </div>
  );
}
