import Link from "next/link";
import { pageUser } from "@/lib/page";
import { listMyGroups } from "@/lib/groups";
import Avatar from "@/components/Avatar";
import NewGroupForms from "./NewGroupForms";

export default async function FriendsPage() {
  const user = await pageUser();
  const groups = listMyGroups(user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">그룹</h1>
        <p className="text-sm text-zinc-400">같은 그룹에 있는 사람끼리만 라이브러리와 프로필이 보여요. 그룹을 누르면 그룹원과 초대코드를 볼 수 있어요.</p>
      </div>

      {groups.length === 0 ? (
        <p className="py-10 text-center text-zinc-400">
          아직 속한 그룹이 없어요. 그룹을 만들어서 초대코드를 친구에게 알려주거나, 받은 코드로 참여하세요.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/friends/group/${g.id}`} className="block space-y-2 rounded-xl border border-zinc-800 p-4 hover:border-zinc-600">
                <div className="flex items-center gap-2">
                  <h2 className="truncate font-semibold">{g.name}</h2>
                  {g.role && (
                    <span className={`shrink-0 rounded px-1 py-0.5 text-[10px] ${g.role === "관리자" ? "bg-amber-600/70 text-white" : "bg-zinc-700 text-zinc-200"}`}>
                      {g.role}
                    </span>
                  )}
                  <span className="ml-auto shrink-0 text-zinc-500" aria-hidden>→</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-2">
                    {g.preview.map((m) => (
                      <Avatar key={m.id} userId={m.id} name={m.display_name} updatedAt={m.avatar_updated_at} size={24} />
                    ))}
                  </div>
                  <span className="text-sm text-zinc-400">{g.member_count}명</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <NewGroupForms />
    </div>
  );
}
