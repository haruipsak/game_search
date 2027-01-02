import Link from "next/link";
import { PlatformBadge } from "@/components/platforms";
import { getEmail } from "@/lib/email";
import { listMyGroups } from "@/lib/groups";
import { mailReady } from "@/lib/mail";
import { pageUser } from "@/lib/page";
import { getHomeSummary } from "@/lib/queries";
import SiteRanking from "./SiteRanking";

const card = "space-y-3 rounded-xl border border-zinc-800 p-4";

function CardTitle({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <h2 className="font-semibold">
      <Link href={href} className="flex items-center justify-between gap-2 hover:underline">
        {children}
        <span className="text-zinc-500" aria-hidden>→</span>
      </Link>
    </h2>
  );
}

/** 홈: 위쪽 메뉴들을 한눈에 요약해서 보여준다 */
export default async function Home() {
  const user = await pageUser();
  const summary = getHomeSummary(user.id);
  const groups = listMyGroups(user.id);

  return (
    <div className="space-y-4">
      {mailReady() && !getEmail(user.id) && (
        <p className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-sm text-zinc-300">
          비밀번호를 잊어도 찾을 수 있게{" "}
          <Link href="/accounts#email" className="text-sky-400 underline">
            이메일을 등록
          </Link>
          해 두세요.
        </p>
      )}
      <h1 className="text-2xl font-bold">{user.display_name}님, 안녕하세요!</h1>
      {(summary.gameCount === 0 || groups.length === 0) && (
        <Link href="/guide" className="flex items-center justify-between gap-2 rounded-xl border border-violet-700 bg-violet-950/40 p-4 hover:border-violet-500">
          <span>
            <span className="block font-semibold">같겜이 처음이신가요?</span>
            <span className="block text-sm text-zinc-300">시작하는 방법과 할 수 있는 것을 가이드에서 볼 수 있어요.</span>
          </span>
          <span className="text-zinc-400" aria-hidden>→</span>
        </Link>
      )}

      <SiteRanking userId={user.id} isPublic={!!user.is_public} />

      <div className="grid gap-3 sm:grid-cols-2">
        <section className={card}>
          <CardTitle href="/library">내 서재</CardTitle>
          {summary.gameCount === 0 ? (
            <p className="text-sm text-zinc-400">
              아직 게임이 없어요.{" "}
              <Link href="/accounts" className="text-sky-400 underline">
                계정 연결하기
              </Link>
            </p>
          ) : (
            <>
              <p className="text-sm text-zinc-300">게임 {summary.gameCount.toLocaleString("ko-KR")}개</p>
              <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-sm text-zinc-400">
                {summary.platforms.map((p) => (
                  <li key={p.platform} className="flex items-center gap-1.5">
                    <PlatformBadge platform={p.platform} />
                    {p.count.toLocaleString("ko-KR")}
                  </li>
                ))}
              </ul>
              {summary.recent.length > 0 && (
                <p className="truncate text-sm text-zinc-400">최근에 한 게임: {summary.recent.join(", ")}</p>
              )}
            </>
          )}
        </section>

        <section className={card}>
          <CardTitle href="/friends">그룹</CardTitle>
          {groups.length === 0 ? (
            <p className="text-sm text-zinc-400">아직 속한 그룹이 없어요. 그룹을 만들거나 초대코드로 참여해 보세요.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {groups.slice(0, 3).map((g) => (
                <li key={g.id}>
                  <Link href={`/friends/group/${g.id}`} className="flex justify-between gap-2 text-zinc-300 hover:text-white">
                    <span className="truncate">{g.name}</span>
                    <span className="shrink-0 text-zinc-400">{g.member_count}명</span>
                  </Link>
                </li>
              ))}
              {groups.length > 3 && <li className="text-zinc-500">외 {groups.length - 3}개</li>}
            </ul>
          )}
        </section>

        <section className={card}>
          <CardTitle href="/search">누가 갖고 있지?</CardTitle>
          <p className="text-sm text-zinc-400">같은 그룹 친구 중 누가 갖고 있는지 찾아요.</p>
          <form action="/search" className="flex gap-2">
            <input
              name="q"
              required
              maxLength={100}
              placeholder="예: 엘든 링, Stardew"
              aria-label="게임 이름"
              className="w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
            />
            <button className="shrink-0 rounded-lg bg-white px-3 text-sm font-medium text-black">검색</button>
          </form>
        </section>

        <section className={card}>
          <CardTitle href="/gamepass">Game Pass</CardTitle>
          <p className="text-sm text-zinc-400">
            {summary.gamepassCount === 0
              ? "지금 Game Pass로 할 수 있는 게임을 볼 수 있어요."
              : `지금 할 수 있는 게임 ${summary.gamepassCount.toLocaleString("ko-KR")}개`}
          </p>
          {summary.gamepassMine > 0 && (
            <p className="text-sm text-zinc-400">그중 {summary.gamepassMine.toLocaleString("ko-KR")}개는 내 서재에도 있어요.</p>
          )}
        </section>
      </div>
    </div>
  );
}
