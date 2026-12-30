import { pageUser } from "@/lib/page";
import { getMyGroups } from "@/lib/groups";
import GroupsView from "./GroupsView";

export default async function FriendsPage() {
  const user = await pageUser();
  const groups = getMyGroups(user.id);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">친구 · 그룹</h1>
        <p className="text-sm text-zinc-400">
          같은 그룹에 있는 사람끼리만 라이브러리와 검색 결과가 보이고, 프로필의 친구 추가 정보(Steam 친구 코드, Discord 등)가 공유돼요.
          초대코드를 친구에게 알려주면 가입할 때 그 그룹에 들어와요.
        </p>
      </div>
      <GroupsView groups={groups} userId={user.id} />
    </div>
  );
}
