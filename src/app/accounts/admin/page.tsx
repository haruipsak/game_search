import Link from "next/link";
import { pageAdmin, getAdminOverview } from "@/lib/admin";
import Avatar from "@/components/Avatar";
import { PlatformBadge, PLATFORM_ORDER } from "@/components/platforms";
import { getMeta } from "@/lib/db";
import { discordBotReady } from "@/lib/discordPlay";
import { getAllFeedback } from "@/lib/feedback";
import { FEEDBACK_KINDS } from "@/lib/feedbackKinds";
import { DeleteGroupButton, DeleteUserButton, FeedbackActions, OwnerSelect } from "./AdminActions";

const day = (ts: number) => new Date(ts).toLocaleDateString("ko-KR");
const ROLE = {
  owner: { label: "만든 사람", cls: "bg-zinc-700 text-zinc-200" },
  manager: { label: "관리자", cls: "bg-amber-600/70 text-white" },
  member: null,
} as const;

/** 사이트 관리자 전용: 가입자, 그룹, 그룹 멤버 한눈에 보기 */
export default async function AdminPage() {
  const me = await pageAdmin();
  const { users, groups, maxUsers } = getAdminOverview();
  const feedback = getAllFeedback();
  const botError = getMeta("discord_bot_error");
  const botAppId = getMeta("discord_app_id");
  const newFeedback = feedback.filter((f) => !f.done).length;
  const noGroup = users.filter((u) => u.groups.length === 0);
  const ownedBy = (id: number) => groups.filter((g) => g.owner?.id === id).map((g) => g.name);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <Link href="/accounts" className="text-sm text-zinc-400 hover:text-white">
          ← 설정
        </Link>
        <h1 className="text-2xl font-bold">관리자 페이지</h1>
        <p className="text-sm text-zinc-400">
          사이트 관리자에게만 보여요. 토큰·비밀번호 같은 민감한 정보는 표시하지 않아요. 삭제는 되돌릴 수 없으니 NAS 백업이 있는지 먼저 확인하세요.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["가입자", `${users.length} / ${maxUsers}명`],
          ["그룹", `${groups.length}개`],
          ["그룹 없는 가입자", `${noGroup.length}명`],
          ["라이브러리 비공개", `${users.filter((u) => !u.is_public).length}명`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-zinc-800 p-3">
            <dt className="text-xs text-zinc-400">{k}</dt>
            <dd className="text-lg font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      {discordBotReady() && (
        <section className="space-y-1 rounded-xl border border-zinc-800 p-3 text-sm">
          <h2 className="font-semibold">Discord 봇</h2>
          {botError ? (
            <p className="text-red-400">{botError}</p>
          ) : (
            <p className="text-zinc-400">{botError === null ? "접속하는 중이에요." : "정상으로 접속했어요."}</p>
          )}
          {botAppId && (
            <a
              href={`https://discord.com/oauth2/authorize?client_id=${botAppId}&scope=bot+applications.commands&permissions=0`}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-sky-400 hover:underline"
            >
              봇을 Discord 서버에 초대하기
            </a>
          )}
        </section>
      )}

      <section id="feedback" className="scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">받은 의견 {newFeedback > 0 && <span className="text-sky-400">(새 의견 {newFeedback}개)</span>}</h2>
        {feedback.length === 0 && <p className="text-sm text-zinc-400">아직 받은 의견이 없어요.</p>}
        <ul className="max-h-[32rem] space-y-2 overflow-y-auto">
          {feedback.map((f) => (
            <li key={f.id} className={`space-y-2 rounded-xl border border-zinc-800 p-3 text-sm ${f.done ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Avatar userId={f.user_id} name={f.display_name} updatedAt={f.avatar_updated_at} size={24} />
                <span className="font-medium">{f.display_name}</span>
                <span className="text-xs text-zinc-500">@{f.username}</span>
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs">{FEEDBACK_KINDS[f.kind]}</span>
                <span className="text-xs text-zinc-500">{day(f.created_at)}</span>
                <span className="ml-auto">
                  <FeedbackActions id={f.id} done={!!f.done} />
                </span>
              </div>
              <p className="break-words whitespace-pre-wrap text-zinc-200">{f.message}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">가입자 ({users.length})</h2>
        <div className="overflow-x-auto rounded-xl border border-zinc-800">
          <table className="w-full min-w-[780px] text-sm">
            <thead className="bg-zinc-900 text-left text-xs text-zinc-400">
              <tr>
                <th className="px-3 py-2 font-medium">이름 / 아이디</th>
                <th className="px-3 py-2 font-medium">가입일</th>
                <th className="px-3 py-2 font-medium">로그인</th>
                <th className="px-3 py-2 font-medium">게임</th>
                <th className="px-3 py-2 font-medium">연결한 플랫폼</th>
                <th className="px-3 py-2 font-medium">그룹</th>
                <th className="px-3 py-2 font-medium">정리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {users.map((u) => (
                <tr key={u.id} className="align-top">
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Avatar userId={u.id} name={u.display_name} updatedAt={u.avatar_updated_at} size={28} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {u.display_name}
                          {u.id === me.id && <span className="ml-1 text-xs text-zinc-400">(나)</span>}
                          {u.is_admin && (
                            <span className="ml-1 rounded bg-indigo-600/70 px-1 py-0.5 text-[10px] text-white">사이트 관리자</span>
                          )}
                        </p>
                        <p className="truncate text-xs text-zinc-500">@{u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-zinc-300">{day(u.created_at)}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-zinc-300">
                    {u.session_expires_at ? "로그인 중" : <span className="text-zinc-500">로그아웃</span>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-zinc-300">
                    {u.game_count}
                    {!u.is_public && <span className="ml-1 text-xs text-zinc-500">(비공개)</span>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {u.platforms.length === 0 ? (
                        <span className="text-xs text-zinc-500">없음</span>
                      ) : (
                        [...u.platforms]
                          .sort((a, b) => PLATFORM_ORDER.indexOf(a) - PLATFORM_ORDER.indexOf(b))
                          .map((p) => <PlatformBadge key={p} platform={p} />)
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {u.groups.length === 0 ? (
                      <span className="text-xs text-red-400">그룹 없음</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {u.groups.map((g) => (
                          <a key={g.id} href={`#group-${g.id}`} className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs hover:bg-zinc-700">
                            {g.name}
                          </a>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {!u.is_admin && u.id !== me.id && (
                      <DeleteUserButton id={u.id} username={u.username} displayName={u.display_name} ownedGroups={ownedBy(u.id)} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">그룹 ({groups.length})</h2>
        {groups.length === 0 && <p className="text-sm text-zinc-400">아직 그룹이 없어요.</p>}
        <div className="space-y-2">
          {groups.map((g) => (
            <details key={g.id} id={`group-${g.id}`} className="group/g scroll-mt-20 rounded-xl border border-zinc-800">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 select-none [&::-webkit-details-marker]:hidden">
                <span className="inline-block text-[10px] text-zinc-500 transition-transform group-open/g:rotate-90">▶</span>
                <span className="font-semibold">{g.name}</span>
                <span className="text-sm text-zinc-400">{g.members.length}명</span>
                <span className="text-xs text-zinc-500">
                  만든 사람 {g.owner ? g.owner.display_name : "없음"} · {day(g.created_at)}
                </span>
                <code className="ml-auto rounded bg-zinc-800 px-2 py-0.5 font-mono text-xs tracking-wider">{g.invite_code}</code>
              </summary>
              <div className="space-y-2 border-t border-zinc-800 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="text-xs text-zinc-400">
                    Discord {g.discord_invite ? "등록됨" : "없음"} · 내보낸 사람 {g.ban_count}명
                  </p>
                  <div className="ml-auto flex flex-wrap items-center gap-4">
                    <OwnerSelect
                      groupId={g.id}
                      groupName={g.name}
                      ownerId={g.owner?.id ?? null}
                      members={g.members.map(({ id, display_name }) => ({ id, display_name }))}
                    />
                    <DeleteGroupButton id={g.id} name={g.name} memberCount={g.members.length} />
                  </div>
                </div>
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {g.members.map((m) => {
                    const role = ROLE[m.role];
                    return (
                      <li key={m.id} className="flex items-center gap-2 rounded-lg border border-zinc-800 px-3 py-2 text-sm">
                        <Avatar userId={m.id} name={m.display_name} updatedAt={m.avatar_updated_at} size={24} />
                        <span className="min-w-0 flex-1 truncate">{m.display_name}</span>
                        {role && <span className={`rounded px-1 py-0.5 text-[10px] ${role.cls}`}>{role.label}</span>}
                        <span className="text-xs text-zinc-500">{day(m.joined_at)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
