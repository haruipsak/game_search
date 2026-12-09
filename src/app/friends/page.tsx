import Link from "next/link";
import { pageUser } from "@/lib/page";
import { getMembers } from "@/lib/queries";

export default async function FriendsPage() {
  const user = await pageUser();
  const members = getMembers();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">친구들</h1>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {members.map((m) => {
          const visible = m.is_public || m.id === user.id;
          const card = (
            <div className="rounded-lg border border-zinc-800 p-4 hover:border-zinc-600">
              <p className="font-medium">
                {m.display_name} {m.id === user.id && <span className="text-xs text-zinc-400">(나)</span>}
              </p>
              <p className="text-sm text-zinc-400">{visible ? `게임 ${m.game_count}개` : "비공개"}</p>
            </div>
          );
          return <li key={m.id}>{visible ? <Link href={m.id === user.id ? "/" : `/friends/${m.id}`}>{card}</Link> : card}</li>;
        })}
      </ul>
    </div>
  );
}
