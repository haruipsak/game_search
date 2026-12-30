import { pageUser } from "@/lib/page";
import { getAccounts } from "@/lib/queries";
import { getDb, plain } from "@/lib/db";
import { getProfile } from "@/lib/profile";
import { AUTH_CODE_URL } from "@/lib/platforms/epic";
import AccountsView from "./AccountsView";
import ProfileForm from "./ProfileForm";
import SettingsForm from "./SettingsForm";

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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">계정 · 설정</h1>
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
    </div>
  );
}
