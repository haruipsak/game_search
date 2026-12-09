import { pageUser } from "@/lib/page";
import { getAccounts } from "@/lib/queries";
import { getDb, plain } from "@/lib/db";
import { AUTH_CODE_URL } from "@/lib/platforms/epic";
import AccountsView from "./AccountsView";
import SettingsForm from "./SettingsForm";

export default async function AccountsPage() {
  const user = await pageUser();
  const accounts = getAccounts(user.id);
  const manualGames = getDb()
    .prepare("SELECT id, platform, title FROM games WHERE user_id = ? AND manual = 1 ORDER BY title COLLATE NOCASE")
    .all(user.id).map(plain) as { id: number; platform: string; title: string }[];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">계정 연결</h1>
        <p className="text-sm text-zinc-400">
          입력한 토큰/키는 서버에 암호화되어 저장되며, 라이브러리를 불러오는 용도로만 사용돼요.
        </p>
      </div>
      <AccountsView accounts={accounts} manualGames={manualGames} epicAuthUrl={AUTH_CODE_URL} />
      <SettingsForm displayName={user.display_name} isPublic={!!user.is_public} />
    </div>
  );
}
