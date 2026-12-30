import Link from "next/link";
import LibraryView from "@/components/LibraryView";
import ProfileCard from "@/components/ProfileCard";
import { getProfile } from "@/lib/profile";
import { getEmail } from "@/lib/email";
import { mailReady } from "@/lib/mail";
import { pageUser } from "@/lib/page";
import { getAccounts, getLibrary } from "@/lib/queries";

export default async function Home() {
  const user = await pageUser();
  const games = getLibrary(user.id);
  const accounts = getAccounts(user.id);

  return (
    <div className="space-y-4">
      {mailReady() && !getEmail(user.id) && (
        <p className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-sm text-zinc-300">
          비밀번호를 잊어도 찾을 수 있게{" "}
          <Link href="/accounts#email" className="text-sky-400 underline">
            이메일을 등록
          </Link>
          해 두세요.
        </p>
      )}
      <ProfileCard userId={user.id} name={user.display_name} profile={getProfile(user.id)} editable />
      <h1 className="text-2xl font-bold">내 서재</h1>
      {accounts.length === 0 ? (
        <div className="rounded-lg border border-zinc-800 p-8 text-center">
          <p className="mb-3 text-zinc-300">아직 연결된 플랫폼이 없어요.</p>
          <Link href="/accounts" className="rounded-lg bg-white px-4 py-2 font-medium text-black">
            계정 연결하러 가기
          </Link>
        </div>
      ) : (
        <LibraryView games={games} />
      )}
    </div>
  );
}
