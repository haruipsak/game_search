import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/page";
import { getMyGroup } from "@/lib/groups";
import { getBoards, getGroupRanking, titleHolders } from "@/lib/ranking";
import GroupView from "./GroupView";
import RankingView from "./RankingView";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string | string[] }> };

export default async function GroupPage({ params, searchParams }: Props) {
  const user = await pageUser();
  // 속해 있지 않은 그룹은 없는 그룹처럼 404
  const group = getMyGroup(user.id, Number((await params).id));
  if (!group) notFound();
  const ranking = (await searchParams).tab === "ranking" ? getGroupRanking(group.id) : null;

  return (
    <div className="space-y-4">
      <Link href="/friends" className="inline-block text-sm text-zinc-400 hover:text-white">
        ← 내 그룹
      </Link>
      <GroupView
        key={group.id}
        group={group}
        userId={user.id}
        titles={ranking ? {} : titleHolders(getBoards(group.id))}
        ranking={ranking && <RankingView ranking={ranking} userId={user.id} />}
      />
    </div>
  );
}
