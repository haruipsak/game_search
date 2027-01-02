"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** 전체 순위 참여 버튼. 누르기 전에 무엇이 보이게 되는지 같이 알려준다 */
export default function JoinRanking() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function join() {
    setBusy(true);
    setFailed(false);
    const res = await fetch("/api/me", { method: "PATCH", body: JSON.stringify({ siteRanking: true }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setFailed(true);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-zinc-800 pt-3">
      <button type="button" onClick={join} disabled={busy} className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-black disabled:opacity-50">
        나도 참여하기
      </button>
      <p className="min-w-52 flex-1 text-xs break-keep text-zinc-400">
        {failed
          ? "참여하지 못했어요. 잠시 뒤 다시 눌러 주세요."
          : "참여하면 다른 그룹 사람도 내 표시 이름과 순위 기록을 볼 수 있어요. 프로필과 게임 목록은 보이지 않고, 설정에서 언제든 빠질 수 있어요."}
      </p>
    </div>
  );
}
