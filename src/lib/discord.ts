import "server-only";
import { FEEDBACK_KINDS, type FeedbackKind } from "./feedbackKinds";

const WEBHOOK = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

/** 웹훅 주소는 아는 사람 누구나 채널에 글을 쓸 수 있는 비밀값이라, 형식이 틀려도 로그에 남기지 않는다 */
function webhookUrl(): string | null {
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  return url && WEBHOOK.test(url) ? url : null;
}

/** 의견을 Discord 로도 보내는지. 의견 보내기 화면의 안내 문구에 쓴다 */
export function discordReady(): boolean {
  return !!webhookUrl();
}

/** 관리자 페이지 주소. 요청의 Host 는 보낸 사람이 꾸밀 수 있어서 .env 의 SITE_URL 만 쓴다 */
function adminUrl(): string | undefined {
  try {
    const url = new URL("/accounts/admin#feedback", process.env.SITE_URL?.trim());
    return /^https?:$/.test(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** 의견 내용이 서식이나 다른 글자로 위장한 링크로 바뀌지 않게 한다. 그대로 적은 주소는 깨지지 않게 둔다 */
const escapeMarkdown = (s: string) => s.replace(/https?:\/\/\S+|[\\*_~`|>#[\]<]/g, (m) => (m.length > 1 ? m : `\\${m}`));

/** 새 의견을 Discord 채널로 알린다. 의견은 이미 DB 에 있으므로 실패해도 로그만 남긴다 */
export async function notifyFeedback(f: { kind: FeedbackKind; message: string; displayName: string; username: string }) {
  const url = webhookUrl();
  if (!url) {
    if (process.env.DISCORD_WEBHOOK_URL?.trim()) console.error("DISCORD_WEBHOOK_URL 형식이 올바르지 않아 의견 알림을 보내지 않았습니다.");
    return;
  }
  const link = adminUrl();
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `새 의견이 왔어요: ${FEEDBACK_KINDS[f.kind]}`,
        embeds: [
          {
            author: { name: `${f.displayName} (@${f.username})`.slice(0, 256) },
            description: escapeMarkdown(f.message),
            ...(link && { title: "관리자 페이지에서 보기", url: link }),
          },
        ],
        // 의견에 @everyone 등이 있어도 멘션하지 않는다
        allowed_mentions: { parse: [] },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error(`Discord 의견 알림 실패: HTTP ${res.status}`);
  } catch (e) {
    console.error(`Discord 의견 알림 실패: ${e instanceof Error ? e.name : "알 수 없는 오류"}`);
  }
}
