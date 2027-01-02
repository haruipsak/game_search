import Link from "next/link";
import LibraryView from "@/components/LibraryView";
import PlayRecords from "@/components/PlayRecords";
import { getPlayRecords } from "@/lib/discordPlay";
import { pageUser } from "@/lib/page";
import { getAccounts, getLibrary } from "@/lib/queries";

export default async function LibraryPage() {
  const user = await pageUser();
  const games = getLibrary(user.id, false);
  const accounts = getAccounts(user.id);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">내 서재</h1>
      <PlayRecords records={getPlayRecords(user.id, true)} editable />
      {accounts.length === 0 ? (
        <div className="rounded-lg border border-zinc-800 p-8 text-center">
          <p className="mb-3 text-zinc-300">아직 연결된 플랫폼이 없어요.</p>
          <Link href="/accounts" className="rounded-lg bg-white px-4 py-2 font-medium text-black">
            계정 연결하러 가기
          </Link>
        </div>
      ) : (
        <LibraryView games={games} editable />
      )}
    </div>
  );
}
