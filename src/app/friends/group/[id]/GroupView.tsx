"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MyGroup } from "@/lib/groups";
import type { TitleKey } from "@/lib/titles";
import Avatar from "@/components/Avatar";
import { CrownedAvatar, TitleBadge, crownSpace } from "@/components/Titles";
import GamerTags from "@/components/GamerTags";
import { copyText } from "@/lib/clipboard";

const input = "rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";

/** 처음에 보여줄 그룹원 수. 많으면 더 보기로 늘린다 */
const PAGE = 24;

/** 그룹 하나의 화면: 초대코드, 관리, 그룹원 또는 랭킹 */
export default function GroupView({
  group: g,
  userId,
  titles,
  ranking,
}: {
  group: MyGroup;
  userId: number;
  /** 랭킹 1위인 그룹원의 칭호 */
  titles: Record<number, TitleKey[]>;
  /** 랭킹 탭이면 그룹원 대신 보여줄 내용 */
  ranking: React.ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const owner = g.members.find((m) => m.is_owner);
  const q = query.trim().toLowerCase();
  const members = q ? g.members.filter((m) => m.display_name.toLowerCase().includes(q)) : g.members;

  async function call(body: Record<string, unknown>, okText: string) {
    setBusy(true);
    const res = await fetch("/api/groups", { method: "POST", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    // 나간 그룹 화면은 더 이상 볼 수 없으니 목록으로
    if (res.ok && body.action === "leave") {
      router.push("/friends");
      return true;
    }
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
      {msg && <p className={`text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold">{g.name}</h1>
        <span className="text-sm text-zinc-400">· {g.members.length}명</span>
        {owner && (
          <Link
            href={owner.id === userId ? "/library" : `/friends/${owner.id}`}
            className="flex items-center gap-1.5 rounded-full border border-zinc-800 py-0.5 pr-2.5 pl-0.5 text-xs text-zinc-300 hover:border-zinc-600"
          >
            <Avatar userId={owner.id} name={owner.display_name} updatedAt={owner.avatar_updated_at} size={20} />
            <span className="text-zinc-500">만든 사람</span>
            {owner.display_name}
            {owner.id === userId && <span className="text-zinc-500">(나)</span>}
          </Link>
        )}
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

      {g.can_manage && <ManagePanel g={g} userId={userId} busy={busy} call={call} />}

      <nav aria-label="그룹 화면" className="flex gap-1 border-b border-zinc-800">
        {[
          { label: "그룹원", href: `/friends/group/${g.id}`, active: !ranking },
          { label: "랭킹", href: `/friends/group/${g.id}?tab=ranking`, active: !!ranking },
        ].map((t) => (
          <Link
            key={t.label}
            href={t.href}
            scroll={false}
            aria-current={t.active ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${t.active ? "border-white text-white" : "border-transparent text-zinc-400 hover:text-white"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {ranking || (
        <>
          {g.members.length > PAGE && (
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShown(PAGE);
              }}
              placeholder="이름으로 찾기"
              aria-label="그룹원 이름으로 찾기"
              className={input}
            />
          )}
          {members.length === 0 && <p className="text-sm text-zinc-400">그 이름의 그룹원이 없어요.</p>}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {members.slice(0, shown).map((m) => {
              const me = m.id === userId;
              const visible = !!m.is_public || me;
              // 카드 안에 복사 버튼이 있어서 카드 전체가 아니라 이름 줄만 링크로 둔다
              return (
                <li key={m.id} className="space-y-2 rounded-lg border border-zinc-800 p-3" style={{ marginTop: crownSpace(titles[m.id] ?? [], 36) || undefined }}>
                  <Link href={me ? "/library" : `/friends/${m.id}`} className="group flex items-center gap-2.5">
                    <CrownedAvatar titles={titles[m.id] ?? []} userId={m.id} name={m.display_name} updatedAt={m.avatar_updated_at} size={36} />
                    <div className="min-w-0">
                      <p className="truncate font-medium group-hover:underline">
                        {m.display_name} {me && <span className="text-xs text-zinc-400">(나)</span>}
                        {m.is_owner && <span className="ml-1 rounded bg-zinc-700 px-1 py-0.5 text-[10px] text-zinc-200">만든 사람</span>}
                        {m.is_manager && (
                          <span className="ml-1 rounded bg-amber-600/70 px-1 py-0.5 text-[10px] text-white">관리자</span>
                        )}
                      </p>
                      <p className="text-xs text-zinc-400">{visible ? `게임 ${m.game_count}개` : "라이브러리 비공개"}</p>
                    </div>
                  </Link>
                  {titles[m.id] && (
                    <p className="flex flex-wrap gap-1">
                      {titles[m.id].map((t) => (
                        <TitleBadge key={t} title={t} />
                      ))}
                    </p>
                  )}
                  {m.bio && <p className="line-clamp-2 text-sm text-zinc-300">{m.bio}</p>}
                  <GamerTags tags={m.gamer_tags} compact />
                </li>
              );
            })}
          </ul>
          {members.length > shown && (
            <button onClick={() => setShown((n) => n + PAGE)} className={`${btn} w-full border border-zinc-700 text-zinc-300`}>
              더 보기 ({members.length - shown}명 남음)
            </button>
          )}
        </>
      )}
    </div>
  );
}

type Call = (body: Record<string, unknown>, okText: string) => Promise<boolean>;

/** 그룹 관리 (만든 사람·관리자에게만 보임). 접었다 펼 수 있다 */
function ManagePanel({ g, userId, busy, call }: { g: MyGroup; userId: number; busy: boolean; call: Call }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const managers = g.members.filter((m) => m.is_manager);
  // 검색 대상: 만든 사람은 나를 뺀 모든 멤버(관리자 설정용), 관리자는 내보낼 수 있는 멤버만
  const candidates = g.members.filter((m) => m.id !== userId && !m.is_owner && (g.is_owner || g.kickable_ids.includes(m.id)));
  const found = q ? candidates.filter((m) => m.display_name.toLowerCase().includes(q)).slice(0, 20) : [];
  return (
    <details className="group/manage rounded-lg border border-zinc-800 bg-zinc-900/40 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-zinc-300 select-none [&::-webkit-details-marker]:hidden">
        <span className="inline-block text-[10px] text-zinc-500 transition-transform group-open/manage:rotate-90">▶</span>
        그룹 관리
      </summary>

      <div className="space-y-4 border-t border-zinc-800 px-3 py-3">
        <form
          className="space-y-1"
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
            call({ action: "rename", groupId: g.id, name }, `그룹 이름을 '${name}'(으)로 바꿨어요.`);
          }}
        >
          <label className="text-xs text-zinc-400">그룹 이름</label>
          <div className="flex gap-2">
            <input name="name" required maxLength={30} defaultValue={g.name} className={`${input} min-w-0 flex-1`} />
            <button disabled={busy} className={`${btn} shrink-0 bg-white text-black`}>
              변경
            </button>
          </div>
        </form>

        <form
          className="space-y-1"
          onSubmit={(e) => {
            e.preventDefault();
            const invite = String(new FormData(e.currentTarget).get("invite") ?? "");
            call({ action: "discord", groupId: g.id, invite }, invite.trim() ? "Discord 서버를 등록했어요." : "Discord 서버 링크를 지웠어요.");
          }}
        >
          <label className="text-xs text-zinc-400">Discord 서버 초대 링크</label>
          <div className="flex gap-2">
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
          </div>
          <p className="text-xs text-zinc-500">
            Discord에서 초대 링크를 만들 때 만료 기간을 &apos;영구&apos;로 해야 계속 쓸 수 있어요. 그룹 멤버에게만 보여요.
          </p>
        </form>

        {g.is_owner && (
          <div className="space-y-1">
            <p className="text-xs text-zinc-400">관리자 · 그룹 이름·Discord 링크를 바꾸고 일반 멤버를 내보낼 수 있어요</p>
            {managers.length === 0 ? (
              <p className="text-xs text-zinc-500">아직 관리자가 없어요. 아래에서 멤버를 찾아 관리자로 설정하세요.</p>
            ) : (
              <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
                {managers.map((m) => (
                  <MemberRow key={m.id} m={m}>
                    <button
                      disabled={busy}
                      onClick={() =>
                        confirm(`${m.display_name}님을 관리자에서 해제하시겠습니까?`) &&
                        call({ action: "manager", groupId: g.id, userId: m.id, allow: false }, `${m.display_name}님을 관리자에서 해제했어요.`)
                      }
                      className="text-xs text-zinc-400 hover:text-white disabled:opacity-50"
                    >
                      관리자 해제
                    </button>
                  </MemberRow>
                ))}
              </ul>
            )}
          </div>
        )}

        {candidates.length > 0 && (
          <div className="space-y-1">
            <label className="text-xs text-zinc-400" htmlFor={`member-search-${g.id}`}>
              멤버 찾기{g.is_owner ? " · 관리자 설정, 내보내기" : " · 내보내기"}
            </label>
            <input
              id={`member-search-${g.id}`}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="이름으로 검색"
              autoComplete="off"
              className={`${input} w-full`}
            />
            {q &&
              (found.length === 0 ? (
                <p className="text-xs text-zinc-500">&apos;{query.trim()}&apos;(이)라는 멤버가 없어요.</p>
              ) : (
                <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
                  {found.map((m) => (
                    <MemberRow key={m.id} m={m}>
                      {g.is_owner && !m.is_manager && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            confirm(
                              `${m.display_name}님을 관리자로 설정하시겠습니까?\n그룹 이름·Discord 링크를 바꾸고 일반 멤버를 내보낼 수 있게 돼요.`,
                            ) &&
                            call({ action: "manager", groupId: g.id, userId: m.id, allow: true }, `${m.display_name}님을 관리자로 설정했어요.`)
                          }
                          className="text-xs text-amber-400 hover:text-amber-200 disabled:opacity-50"
                        >
                          관리자로 설정
                        </button>
                      )}
                      {m.is_manager && <span className="text-xs text-zinc-500">관리자</span>}
                      {g.kickable_ids.includes(m.id) && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            confirm(
                              `${m.display_name}님을 '${g.name}' 그룹에서 내보낼까요?\n내보낸 사람은 이 그룹 초대코드로 다시 들어올 수 없어요.`,
                            ) && call({ action: "kick", groupId: g.id, userId: m.id }, `${m.display_name}님을 내보냈어요.`)
                          }
                          className="text-xs text-red-400 hover:text-orange-300 disabled:opacity-50"
                        >
                          그룹에서 내보내기
                        </button>
                      )}
                    </MemberRow>
                  ))}
                </ul>
              ))}
          </div>
        )}

        {g.bans.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs text-zinc-400">내보낸 사람 ({g.bans.length})</p>
            <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
              {g.bans.map((b) => (
                <li key={b.id} className="flex items-center gap-2 px-3 py-2">
                  <span>{b.display_name}</span>
                  <span className="text-xs text-zinc-500">{new Date(b.banned_at).toLocaleDateString("ko-KR")}</span>
                  <button
                    disabled={busy}
                    onClick={() =>
                      call({ action: "unban", groupId: g.id, userId: b.id }, `${b.display_name}님의 차단을 풀었어요. 초대코드로 다시 들어올 수 있어요.`)
                    }
                    className="ml-auto text-xs text-zinc-400 hover:text-white disabled:opacity-50"
                  >
                    차단 해제
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}

/** 관리 패널의 멤버 한 줄 (프로필 사진 + 이름 + 오른쪽 버튼들) */
function MemberRow({ m, children }: { m: MyGroup["members"][number]; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <Avatar userId={m.id} name={m.display_name} updatedAt={m.avatar_updated_at} size={24} />
        <span className="truncate">{m.display_name}</span>
      </span>
      {children}
    </li>
  );
}
