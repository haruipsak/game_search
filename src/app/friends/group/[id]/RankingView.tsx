import Link from "next/link";
import GameImage from "@/components/GameImage";
import { formatHours } from "@/components/platforms";
import { Crown, CrownedAvatar, TitleBadge } from "@/components/Titles";
import { discordBotReady } from "@/lib/discordPlay";
import { MIN_PEOPLE, type GroupRanking } from "@/lib/ranking";
import { TITLES, TITLE_KEYS, type TitleKey } from "@/lib/titles";

const games = (n: number) => `${n.toLocaleString("ko-KR")}개`;
export const VALUE: Record<TitleKey, (n: number) => string> = {
  rich: games,
  collector: games,
  crazy: formatHours,
  power: formatHours,
};

/** 그룹 화면의 랭킹 탭 */
export default function RankingView({ ranking, userId }: { ranking: GroupRanking; userId: number }) {
  if (ranking.people < MIN_PEOPLE) {
    return (
      <p className="py-10 text-center text-zinc-400">라이브러리를 공개한 그룹원이 {MIN_PEOPLE}명 이상이면 순위를 볼 수 있어요.</p>
    );
  }
  // Discord 봇을 쓰지 않는 사이트에서는 접속 시간 순위를 숨긴다
  const showPower = discordBotReady() || ranking.boards.power.length > 0;
  return (
    <div className="space-y-6">
      <div className={`grid gap-3 ${showPower ? "sm:grid-cols-2" : "lg:grid-cols-3"}`}>
        {TITLE_KEYS.filter((key) => key !== "power" || showPower).map((key) => (
          <section key={key} className="space-y-3 rounded-xl border border-zinc-800 p-4">
            <div>
              <h2 className="flex h-8 items-center gap-2 text-lg font-semibold">
                <Crown title={key} size={24} />
                {TITLES[key].name}
              </h2>
              <p className="text-xs text-zinc-400">{TITLES[key].desc}</p>
            </div>
            {ranking.boards[key].length === 0 ? (
              <p className="text-sm text-zinc-500">아직 순위를 매길 기록이 없어요.</p>
            ) : (
              <ol className="space-y-3">
                {ranking.boards[key].map((p) => (
                  <li key={p.id} className={`flex items-center gap-3 ${p.rank === 1 ? "pt-5" : ""}`}>
                    <span className="w-4 shrink-0 text-center text-sm text-zinc-400">{p.rank}</span>
                    <CrownedAvatar title={p.rank === 1 ? key : undefined} userId={p.id} name={p.name} updatedAt={p.avatar} size={p.rank === 1 ? 44 : 32} />
                    <span className="min-w-0 flex-1">
                      <Link href={p.id === userId ? "/library" : `/friends/${p.id}`} className="block truncate text-sm font-medium hover:underline">
                        {p.name} {p.id === userId && <span className="text-xs text-zinc-400">(나)</span>}
                      </Link>
                      {p.rank === 1 && <TitleBadge title={key} />}
                      {p.game && <span className="block truncate text-xs text-zinc-400">{p.game}</span>}
                    </span>
                    <span className="shrink-0 text-sm text-zinc-300">{VALUE[key](p.value)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">우리 그룹이 많이 한 게임</h2>
          <p className="text-xs text-zinc-400">해본 사람이 많은 순서예요. 같으면 다 합친 플레이 시간이 긴 게임이 위로 가요.</p>
        </div>
        {ranking.games.length === 0 ? (
          <p className="text-sm text-zinc-500">아직 플레이 기록이 없어요.</p>
        ) : (
          <ol className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
            {ranking.games.map((g, i) => (
              <li key={g.title_norm} className="flex items-center gap-3 p-3">
                <span className="w-5 shrink-0 text-center text-sm text-zinc-400">{i + 1}</span>
                <span className="flex h-9 w-16 shrink-0 overflow-hidden rounded bg-zinc-800">
                  <GameImage src={g.image_url} title={g.title} small />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium" title={g.title}>
                    {g.title}
                  </span>
                  {g.top && (
                    <span className="block truncate text-xs text-zinc-400">
                      제일 많이 한 사람: {g.top.name} ({VALUE.crazy(g.top.minutes)})
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-right text-sm">
                  {g.players}명{g.minutes > 0 && <span className="block text-xs text-zinc-400">{VALUE.crazy(g.minutes)}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-500">
        <li>재미로 보는 순위예요. 라이브러리를 비공개로 한 사람과 숨긴 게임은 빠져요.</li>
        <li>같은 수면 플레이 시간이 긴 사람이, 플레이 시간이 같으면 게임이 많은 사람이 위로 가요.</li>
        <li>부자왕과 수집왕은 Game Pass와 PS Plus 게임을 빼고 세요. PlayStation은 다시 동기화해야 PS Plus 게임이 빠져요.</li>
        <li>안 한 게임은 Steam, Epic, PlayStation에서만 알 수 있어요. 플레이 기록이 하나도 없는 계정은 세지 않아요.</li>
        <li>Xbox와 Nintendo는 플레이 시간을 알 수 없어서 미친왕 순위에 들어가지 않아요.</li>
        {showPower && <li>한전 이벤트 왕은 설정에서 Discord를 연결한 사람만 들어가요. 게임을 켜 두기만 한 시간도 포함돼요.</li>}
      </ul>
    </div>
  );
}
