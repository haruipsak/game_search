import { pageUser } from "@/lib/page";
import { getGamePass, getGamePassOwners } from "@/lib/queries";
import { formatDate } from "@/components/platforms";
import GamePassView from "./GamePassView";

export default async function GamePassPage() {
  const user = await pageUser();
  const { items, updatedAt, error } = await getGamePass();
  const owners = getGamePassOwners(user.id);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Xbox Game Pass 카탈로그</h1>
        <p className="text-sm text-zinc-400">
          한국 스토어 기준 현재 Game Pass 게임 목록 · 마지막 갱신 {formatDate(updatedAt)} (12시간마다 자동 갱신)
        </p>
        {error && <p className="text-sm text-red-400">카탈로그 갱신 실패: {error}</p>}
      </div>
      <GamePassView items={items} owners={owners} isAdmin={!!user.is_admin} />
    </div>
  );
}
