import { pageUser } from "@/lib/page";
import { getMyFeedback } from "@/lib/feedback";
import { discordReady } from "@/lib/discord";
import { FEEDBACK_KINDS } from "@/lib/feedbackKinds";
import FeedbackForm from "./FeedbackForm";

export default async function FeedbackPage() {
  const user = await pageUser();
  const mine = getMyFeedback(user.id);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">의견 보내기</h1>
        <p className="text-sm text-zinc-400">
          개선할 점이나 오류를 개발자에게 알려주세요. 이름과 아이디가 함께 전달되고, 그룹 친구들에게는 보이지 않아요. 비밀번호나 토큰은 적지 마세요.
        </p>
        {discordReady() && (
          <p className="text-sm text-zinc-400">보낸 내용은 개발자의 Discord 채널로도 전달돼요. 탈퇴해도 Discord에 전달된 내용은 남을 수 있어요.</p>
        )}
      </div>
      <FeedbackForm />
      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">내가 보낸 의견</h2>
          <ul className="space-y-2">
            {mine.map((f) => (
              <li key={f.id} className="space-y-1 rounded-xl border border-zinc-800 p-3 text-sm">
                <p className="flex items-center gap-2 text-xs text-zinc-500">
                  <span>{FEEDBACK_KINDS[f.kind]}</span>
                  <span>{new Date(f.created_at).toLocaleDateString("ko-KR")}</span>
                  <span className={`ml-auto ${f.done ? "text-green-400" : ""}`}>{f.done ? "개발자가 확인했어요" : "전달됨"}</span>
                </p>
                <p className="break-words whitespace-pre-wrap text-zinc-200">{f.message}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
