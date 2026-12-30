import Link from "next/link";
import { pageUser } from "@/lib/page";
import { getGroupLibrary, searchOwners } from "@/lib/queries";
import { formatPlaytime, PlatformBadge } from "@/components/platforms";
import Avatar from "@/components/Avatar";
import GroupLibraryView from "./GroupLibraryView";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await pageUser();
  const q = ((await searchParams).q ?? "").slice(0, 100);
  const hits = q ? searchOwners(q, user.id) : [];
  const library = q ? null : getGroupLibrary(user.id);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">누가 갖고 있지?</h1>
      <p className="text-sm text-zinc-400">게임 이름으로 검색하면 같은 그룹 친구들 중 누가 어떤 플랫폼에서 갖고 있는지 보여줘요.</p>
      <form className="flex gap-2">
        <input
          key={q}
          name="q"
          defaultValue={q}
          autoFocus
          placeholder="예: 엘든 링, Stardew"
          className="w-full max-w-md rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2"
        />
        <button className="shrink-0 rounded-lg bg-white px-4 font-medium text-black">검색</button>
      </form>

      {q && (
        <Link href="/search" className="inline-block text-sm text-zinc-400 hover:text-white">
          ← 그룹 서재로 돌아가기
        </Link>
      )}
      {q && hits.length === 0 && <p className="text-zinc-400">검색 결과가 없어요.</p>}

      {library && (
        <section className="space-y-4 pt-4">
          <div>
            <h2 className="text-xl font-bold">그룹 서재</h2>
            <p className="text-sm text-zinc-400">같은 그룹 사람들이 가진 게임이에요. 라이브러리를 비공개로 한 사람의 게임은 빠져요.</p>
          </div>
          {library.groups.length === 0 ? (
            <p className="py-10 text-center text-zinc-400">
              아직 들어간 그룹이 없어요.{" "}
              <Link href="/friends" className="text-sky-400 underline">
                그룹 만들거나 참여하기
              </Link>
            </p>
          ) : library.games.length === 0 ? (
            <p className="py-10 text-center text-zinc-400">아직 그룹 사람들이 연결한 게임이 없어요.</p>
          ) : (
            <GroupLibraryView library={library} viewerId={user.id} />
          )}
        </section>
      )}

      <ul className="space-y-2">
        {hits.map((h) => {
          const byUser = new Map<number, { id: number; name: string; avatar: number | null; platforms: string[]; playtime: number }>();
          for (const o of h.owners) {
            const e = byUser.get(o.userId) ?? { id: o.userId, name: o.name, avatar: o.avatar, platforms: [], playtime: 0 };
            if (!e.platforms.includes(o.platform)) e.platforms.push(o.platform);
            e.playtime += o.playtime ?? 0;
            byUser.set(o.userId, e);
          }
          return (
            <li key={h.title_norm} className="flex gap-3 rounded-lg border border-zinc-800 p-3">
              <div className="h-16 w-28 shrink-0 overflow-hidden rounded bg-zinc-800">
                {h.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={h.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <p className="font-medium">
                  {h.title}{" "}
                  {h.in_gamepass && (
                    <span className="ml-1 rounded bg-green-500 px-1.5 py-0.5 text-[10px] font-semibold text-black">Game Pass</span>
                  )}
                </p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {[...byUser.values()].map((u) => (
                    <li key={u.id} className="flex items-center gap-1.5">
                      <Avatar userId={u.id} name={u.name} updatedAt={u.avatar} size={20} />
                      <span className="text-zinc-200">{u.name}</span>
                      {u.platforms.map((p) => (
                        <PlatformBadge key={p} platform={p} />
                      ))}
                      {formatPlaytime(u.playtime) && <span className="text-xs text-zinc-500">{formatPlaytime(u.playtime)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
