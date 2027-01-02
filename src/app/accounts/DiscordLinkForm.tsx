"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { DiscordLink } from "@/lib/discordPlay";

/** Discord 계정을 연결해 게임 접속 시간을 기록하는 설정 */
export default function DiscordLinkForm({ link, inviteUrl }: { link: DiscordLink | null; inviteUrl: string | null }) {
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/me/discord", { method: "POST", body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "실패했어요.");
      else setCode(data.code ?? null);
      router.refresh();
    } catch {
      setError("서버에 연결하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";

  return (
    <section id="discord" className="scroll-mt-20 space-y-3 rounded-xl border border-zinc-800 p-4">
      <h2 className="text-lg font-semibold">Discord 접속 시간 기록</h2>
      <p className="text-sm text-zinc-400">
        Discord에 표시되는 &quot;○○ 하는 중&quot;을 보고 게임을 켜 둔 시간을 재요. 마비노기처럼 연동이 없는 게임도 기록할 수 있어요.
      </p>
      {link ? (
        <>
          <p className="text-sm">
            연결된 계정: <span className="font-medium">{link.name}</span>
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={link.enabled} disabled={busy} onChange={(e) => call({ action: "toggle", enabled: e.target.checked })} />
            접속 시간 기록하기
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirm("연결을 끊으면 지금까지의 접속 시간 기록도 모두 지워져요. 끊을까요?")) call({ action: "unlink" });
            }}
            className={`${btn} border border-zinc-700 text-red-400`}
          >
            연결 끊고 기록 지우기
          </button>
        </>
      ) : code ? (
        <div className="space-y-2 text-sm">
          <p>같겜 봇이 있는 Discord 서버의 아무 채널에서 /같겜연결 을 입력해 명령을 고른 뒤, 코드 칸에 아래 코드를 넣으세요. 10분 동안 쓸 수 있어요.</p>
          <p>
            <code className="rounded bg-zinc-800 px-2 py-1 font-mono select-all">{code}</code>
          </p>
          <p className="text-zinc-400">이 코드는 다른 사람에게 알려주지 마세요.</p>
          <button type="button" onClick={() => location.reload()} className={`${btn} bg-white text-black`}>
            입력했어요
          </button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => call({ action: "code" })} className={`${btn} bg-white text-black`}>
          연결 코드 받기
        </button>
      )}
      {!link && inviteUrl && (
        <details className="text-sm">
          <summary className="cursor-pointer text-zinc-300">같겜 봇이 있는 서버에 들어가 있지 않나요?</summary>
          <div className="mt-2 space-y-2 text-zinc-400">
            <p>Discord는 봇과 같은 서버에 있는 사람의 “○○ 하는 중”만 봇에게 보여줘요. 그래서 봇과 함께 들어가 있는 서버가 하나는 필요해요.</p>
            <p>내가 관리하는 서버에 봇을 직접 넣어도 돼요. Discord에서 혼자 쓰는 서버를 새로 만들어 넣어도 똑같이 기록돼요.</p>
            <a href={inviteUrl} target="_blank" rel="noreferrer" className="inline-block text-sky-400 underline">
              내 서버에 봇 넣기
            </a>
            <p className="text-xs text-zinc-500">봇은 대화를 읽지 않고, 연결한 사람의 게임 활동만 저장해요. 기록하는 동안에는 봇과 같은 서버에 있어야 해요.</p>
          </div>
        </details>
      )}
      {error && (
        <p role="status" className="text-sm text-red-400">
          {error}
        </p>
      )}
      <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-500">
        <li>연결한 뒤부터 기록해요. Discord 설정에서 활동 공유를 켜고, 온라인 상태여야 해요.</li>
        <li>게임별 최장·누적 접속 시간과 마지막으로 한 날을 저장하고, 라이브러리를 공개했다면 같은 그룹 사람도 볼 수 있어요.</li>
        <li>켜 두기만 한 시간도 포함되고, 10분 안에 다시 켜면 이어서 한 것으로 세요.</li>
      </ul>
    </section>
  );
}
