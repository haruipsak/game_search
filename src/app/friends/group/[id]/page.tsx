import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/page";
import { getMyGroup } from "@/lib/groups";
import GroupView from "./GroupView";

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser();
  // 속해 있지 않은 그룹은 없는 그룹처럼 404
  const group = getMyGroup(user.id, Number((await params).id));
  if (!group) notFound();

  return (
    <div className="space-y-4">
      <Link href="/friends" className="inline-block text-sm text-zinc-400 hover:text-white">
        ← 내 그룹
      </Link>
      <GroupView key={group.id} group={group} userId={user.id} />
    </div>
  );
}
