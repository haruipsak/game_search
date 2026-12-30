import Link from "next/link";
import { pageUser } from "@/lib/page";
import { getEmail } from "@/lib/email";
import { mailReady } from "@/lib/mail";
import { getAccounts } from "@/lib/queries";
import { getDb, plain } from "@/lib/db";
import { getProfile } from "@/lib/profile";
import { countNewFeedback } from "@/lib/feedback";
import { AUTH_CODE_URL } from "@/lib/platforms/epic";
import AccountsView from "./AccountsView";
import EmailForm from "./EmailForm";
import ProfileForm from "./ProfileForm";
import SettingsForm from "./SettingsForm";
import WithdrawButton from "./WithdrawButton";

export default async function AccountsPage() {
  const user = await pageUser();
  const accounts = getAccounts(user.id);
  const db = getDb();
  const manualGames = db
    .prepare("SELECT id, platform, title FROM games WHERE user_id = ? AND manual = 1 ORDER BY title COLLATE NOCASE")
    .all(user.id).map(plain) as { id: number; platform: string; title: string }[];
  // '자주 하는 게임' 고르기용: 여러 플랫폼에 있는 같은 게임은 하나로
  const games = db
    .prepare("SELECT title_norm, MIN(title) AS title FROM games WHERE user_id = ? GROUP BY title_norm ORDER BY title COLLATE NOCASE")
    .all(user.id).map(plain) as { title_norm: string; title: string }[];
  const profile = getProfile(user.id);
  const newFeedback = user.is_admin ? countNewFeedback() : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">설정</h1>
        <p className="text-sm text-zinc-400">
          입력한 토큰/키는 서버에 암호화되어 저장되며, 라이브러리를 불러오는 용도로만 사용돼요.
        </p>
      </div>
      <AccountsView accounts={accounts} manualGames={manualGames} epicAuthUrl={AUTH_CODE_URL} />
      <ProfileForm
        userId={user.id}
        name={user.display_name}
        avatarUpdatedAt={profile.avatar_updated_at}
        bio={profile.bio}
        tags={profile.gamer_tags}
        favorites={profile.favorites.map(({ title_norm, title }) => ({ title_norm, title }))}
        games={games}
      />
      <SettingsForm displayName={user.display_name} isPublic={!!user.is_public} />
      {mailReady() && <EmailForm email={getEmail(user.id)} />}
      {!!user.is_admin && (
        <Link
          href="/accounts/admin"
          className="flex items-center justify-between rounded-xl border border-zinc-800 p-4 hover:border-zinc-600"
        >
          <div>
            <p className="font-semibold">
              관리자 페이지
              {newFeedback > 0 && <span className="ml-2 rounded-full bg-sky-600 px-2 py-0.5 text-xs">새 의견 {newFeedback}</span>}
            </p>
            <p className="text-sm text-zinc-400">가입자, 그룹, 받은 의견을 한눈에 봐요. 사이트 관리자에게만 보여요.</p>
          </div>
          <span className="text-zinc-500">→</span>
        </Link>
      )}
      {user.is_admin ? (
        <p className="text-sm text-zinc-500">사이트 관리자는 탈퇴할 수 없어요.</p>
      ) : (
        <WithdrawButton />
      )}
    </div>
  );
}
