"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PasswordInput from "@/components/PasswordInput";

type Props = { isPublic: boolean; showAdult: boolean; adultCount: number; unknownCount: number; siteRanking: boolean };

export default function SettingsForm({ isPublic, showAdult, adultCount, unknownCount, siteRanking }: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(body: Record<string, unknown>) {
    const res = await fetch("/api/me", { method: "PATCH", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setMsg({ ok: res.ok, text: res.ok ? "저장했어요." : data.error ?? "실패" });
    if (res.ok && body.newPassword) {
      router.push("/login");
    }
    router.refresh();
    return res.ok;
  }

  const btn = "rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-black";

  return (
    <section className="space-y-4 rounded-xl border border-zinc-800 p-4">
      <h2 className="text-lg font-semibold">내 설정</h2>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" defaultChecked={isPublic} onChange={(e) => save({ isPublic: e.target.checked })} />
        같은 그룹 사람들에게 내 라이브러리 공개
      </label>
      <div className="space-y-1">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" defaultChecked={showAdult} onChange={(e) => save({ showAdult: e.target.checked })} />
          <span>
            성인 게임도 보여주기 <span className="text-zinc-400">(내 서재에 {adultCount}개{unknownCount > 0 && `, 확인 안 됨 ${unknownCount}개`})</span>
          </span>
        </label>
        <p className="text-xs break-keep text-zinc-500">
          꺼 두면 성인 게임은 나에게만 보이고, 그룹 사람들의 화면과 검색, 랭킹에서 빠져요. Steam에서 지워져 성인용인지 확인할 수 없는 게임도 같이 숨겨요. 다른 플랫폼의 게임은 자동으로 찾지 못하니 내 서재에서 하나씩 숨겨 주세요.
        </p>
      </div>
      <div className="space-y-1">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" defaultChecked={siteRanking} onChange={(e) => save({ siteRanking: e.target.checked })} />
          홈의 전체 순위에 참여하기
        </label>
        <p className="text-xs break-keep text-zinc-500">
          켜면 다른 그룹 사람도 순위에서 내 표시 이름과 게임 수, 플레이 시간을 볼 수 있어요. 프로필과 게임 목록은 보이지 않아요. 라이브러리를 공개했을 때만 참여돼요.
        </p>
      </div>
      <form
        className="max-w-sm space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          if (fd.get("newPassword") !== fd.get("confirmPassword")) {
            setMsg({ ok: false, text: "새 비밀번호가 서로 달라요. 다시 확인해 주세요." });
            return;
          }
          save({ currentPassword: fd.get("currentPassword"), newPassword: fd.get("newPassword") });
        }}
      >
        <PasswordInput
          name="currentPassword"
          autoComplete="current-password"
          placeholder="현재 비밀번호"
          aria-label="현재 비밀번호"
          required
        />
        <PasswordInput
          name="newPassword"
          autoComplete="new-password"
          placeholder="새 비밀번호 (8자 이상)"
          aria-label="새 비밀번호"
          minLength={8}
          required
        />
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="새 비밀번호 확인"
          aria-label="새 비밀번호 확인"
          minLength={8}
          required
        />
        <button className={btn}>비밀번호 변경</button>
      </form>
      {msg && <p className={`text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
    </section>
  );
}
