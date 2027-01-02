import Link from "next/link";
import { CrownedAvatar } from "@/components/Titles";
import { discordBotReady } from "@/lib/discordPlay";
import { getSiteRanking, MIN_PEOPLE } from "@/lib/ranking";
import { getSharing } from "@/lib/sharing";
import { TITLES, TITLE_KEYS } from "@/lib/titles";
import { VALUE } from "./friends/group/[id]/RankingView";
import JoinRanking from "./JoinRanking";

/** 홈 위쪽의 전체 순위. 참여를 켠 사람만 나온다 */
export default function SiteRanking({ userId, isPublic }: { userId: number; isPublic: boolean }) {
  const ranking = getSiteRanking(userId);
  const joined = getSharing(userId).siteRanking;
  const showPower = discordBotReady() || ranking.boards.power.top.length > 0;

  return (
    <section className="space-y-3 rounded-xl border border-zinc-800 p-4">
      <div>
        <h2 className="font-semibold">👑 같겜 전체 순위</h2>
        <p className="text-xs text-zinc-400">모든 그룹에서 참여한 {ranking.people.toLocaleString("ko-KR")}명의 순위예요.</p>
      </div>

      {ranking.people < MIN_PEOPLE ? (
        <p className="text-sm text-zinc-400">참여한 사람이 {MIN_PEOPLE}명 이상이면 순위가 나와요.</p>
      ) : (
        <div className={`grid grid-cols-2 gap-x-4 gap-y-5 ${showPower ? "lg:grid-cols-4" : "sm:grid-cols-3"}`}>
          {TITLE_KEYS.filter((key) => key !== "power" || showPower).map((key) => {
            const { top, mine } = ranking.boards[key];
            return (
              <div key={key} className="min-w-0 space-y-2">
                <div>
                  <h3 className="text-sm font-semibold">{TITLES[key].name}</h3>
                  <p className="text-[11px] break-keep text-zinc-500">{TITLES[key].desc}</p>
                </div>
                {top.length === 0 && <p className="text-xs text-zinc-500">아직 기록이 없어요.</p>}
                <ol className="space-y-2">
                  {top.map((p) => (
                    <li key={p.rank} className={`flex items-center gap-2 ${p.rank === 1 ? "pt-5" : ""}`}>
                      <span className="w-3 shrink-0 text-center text-xs text-zinc-400">{p.rank}</span>
                      <span className="flex w-9 shrink-0 justify-center">
                        <CrownedAvatar title={p.rank === 1 ? key : undefined} userId={p.id} name={p.name} updatedAt={p.avatar} size={p.rank === 1 ? 36 : 28} />
                      </span>
                      <span className="min-w-0 flex-1">
                        {p.known ? (
                          <Link href={p.id === userId ? "/library" : `/friends/${p.id}`} className="block truncate text-sm font-medium hover:underline">
                            {p.name}
                            {p.id === userId && <span className="text-xs text-zinc-400"> (나)</span>}
                          </Link>
                        ) : (
                          <span className="block truncate text-sm font-medium">{p.name}</span>
                        )}
                        <span className="block text-xs text-zinc-400">{VALUE[key](p.value)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                {mine && (
                  <p className="border-t border-zinc-800 pt-2 text-xs text-zinc-300">
                    나는 {mine.rank}위 · {VALUE[key](mine.value)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!isPublic ? (
        <p className="text-xs break-keep text-zinc-400">
          라이브러리를 비공개로 해서 순위에 나오지 않아요.{" "}
          <Link href="/accounts" className="text-sky-400 underline">
            설정
          </Link>
          에서 바꿀 수 있어요.
        </p>
      ) : (
        !joined && <JoinRanking />
      )}
    </section>
  );
}
