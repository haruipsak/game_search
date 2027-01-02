import Link from "next/link";
import { pageUser } from "@/lib/page";
import { getEmail } from "@/lib/email";
import { mailReady } from "@/lib/mail";
import { getAccounts } from "@/lib/queries";
import { getSharing } from "@/lib/sharing";
import { getDb, plain } from "@/lib/db";
import { countNewFeedback } from "@/lib/feedback";
import { botInviteUrl, discordBotReady, getDiscordLink } from "@/lib/discordPlay";
import { AUTH_CODE_URL } from "@/lib/platforms/epic";
import AccountsView from "./AccountsView";
import DiscordLinkForm from "./DiscordLinkForm";
import EmailForm from "./EmailForm";
import SettingsForm from "./SettingsForm";
import WithdrawButton from "./WithdrawButton";

export default async function AccountsPage() {
  const user = await pageUser();
  const accounts = getAccounts(user.id);
  const db = getDb();
  const manualGames = db
    .prepare("SELECT id, platform, title FROM games WHERE user_id = ? AND manual = 1 ORDER BY title COLLATE NOCASE")
    .all(user.id).map(plain) as { id: number; platform: string; title: string }[];
  const newFeedback = user.is_admin ? countNewFeedback() : 0;
  const discordLink = getDiscordLink(user.id);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">설정</h1>
        <p className="text-sm text-zinc-400">
          입력한 토큰/키는 서버에 암호화되어 저장되며, 라이브러리를 불러오는 용도로만 사용돼요.
        </p>
      </div>
      <AccountsView accounts={accounts} manualGames={manualGames} epicAuthUrl={AUTH_CODE_URL} />
      {(discordBotReady() || discordLink) && <DiscordLinkForm link={discordLink} inviteUrl={botInviteUrl()} />}
      <SettingsForm isPublic={!!user.is_public} {...getSharing(user.id)} />
      {mailReady() && <EmailForm email={getEmail(user.id)} />}
      <Link
        href="/feedback"
        className="flex items-center justify-between rounded-xl border border-zinc-800 p-4 hover:border-zinc-600"
      >
        <div>
          <p className="font-semibold">의견 보내기</p>
          <p className="text-sm text-zinc-400">불편한 점이나 바라는 점을 개발자에게 알려주세요. 보낸 의견도 여기서 볼 수 있어요.</p>
        </div>
        <span className="text-zinc-500" aria-hidden>→</span>
      </Link>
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
