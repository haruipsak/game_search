"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** 관리자 정리 요청. 되돌릴 수 없는 작업은 이름을 직접 입력해야 진행한다 */
function useAdminCall() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(body: Record<string, unknown>, okText?: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin", { method: "POST", body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (okText) alert(okText);
        router.refresh();
      } else {
        // 앱이 거절하면 이유(error)가 온다. 없으면 앱이 꺼져 있어 역방향 프록시가 대신 답한 것이다
        alert(data.error ?? `서버가 응답하지 않았어요 (오류 ${res.status}). 업데이트로 다시 시작하는 중일 수 있으니 1분쯤 뒤에 다시 눌러 주세요.`);
      }
    } catch {
      alert("서버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

/** 사용자가 정확한 이름을 입력했을 때만 true */
function confirmByTyping(message: string, expected: string): boolean {
  const typed = prompt(`${message}\n\n계속하려면 '${expected}' 을(를) 그대로 입력하세요.`);
  if (typed === null) return false;
  if (typed.trim() !== expected) {
    alert("입력한 내용이 달라서 취소했어요.");
    return false;
  }
  return true;
}

const danger = "text-xs text-red-400 hover:text-orange-300 disabled:opacity-50";

export function FeedbackActions({ id, done }: { id: number; done: boolean }) {
  const { busy, run } = useAdminCall();
  return (
    <span className="flex shrink-0 gap-3">
      <button
        disabled={busy}
        className="text-xs text-sky-400 hover:text-sky-300 disabled:opacity-50"
        onClick={() => run({ action: "feedbackDone", feedbackId: id, done: !done })}
      >
        {done ? "확인 취소" : "확인함"}
      </button>
      <button
        disabled={busy}
        className={danger}
        onClick={() => confirm("이 의견을 삭제할까요? 되돌릴 수 없어요.") && run({ action: "deleteFeedback", feedbackId: id })}
      >
        삭제
      </button>
    </span>
  );
}

export function DeleteUserButton({ id, username, displayName, ownedGroups }: {
  id: number;
  username: string;
  displayName: string;
  /** 이 사람이 만든 그룹 이름들 (삭제 시 넘겨지거나 지워짐을 안내) */
  ownedGroups: string[];
}) {
  const { busy, run } = useAdminCall();
  return (
    <button
      disabled={busy}
      className={danger}
      onClick={() => {
        const owned = ownedGroups.length
          ? `\n만든 그룹(${ownedGroups.join(", ")})은 가장 먼저 들어온 다른 멤버에게 넘어가고, 멤버가 없으면 그룹도 삭제돼요.`
          : "";
        if (
          confirmByTyping(
            `${displayName}(@${username}) 님을 삭제할까요?\n연결한 계정, 게임 목록, 프로필이 모두 지워지고 되돌릴 수 없어요.${owned}`,
            username,
          )
        ) {
          run({ action: "deleteUser", userId: id }, `${displayName} 님을 삭제했어요.`);
        }
      }}
    >
      삭제
    </button>
  );
}

export function DeleteGroupButton({ id, name, memberCount }: { id: number; name: string; memberCount: number }) {
  const { busy, run } = useAdminCall();
  return (
    <button
      disabled={busy}
      className={danger}
      onClick={() => {
        if (
          confirmByTyping(
            `'${name}' 그룹을 삭제할까요?\n멤버 ${memberCount}명은 이 그룹에서 빠지고(계정은 그대로), 초대코드도 더 이상 쓸 수 없어요. 되돌릴 수 없어요.`,
            name,
          )
        ) {
          run({ action: "deleteGroup", groupId: id }, `'${name}' 그룹을 삭제했어요.`);
        }
      }}
    >
      그룹 삭제
    </button>
  );
}

export function OwnerSelect({ groupId, groupName, ownerId, members }: {
  groupId: number;
  groupName: string;
  ownerId: number | null;
  members: { id: number; display_name: string }[];
}) {
  const { busy, run } = useAdminCall();
  return (
    <label className="flex items-center gap-2 text-xs text-zinc-400">
      만든 사람 바꾸기
      <select
        disabled={busy}
        value={ownerId ?? ""}
        onChange={(e) => {
          const next = members.find((m) => m.id === Number(e.target.value));
          if (!next) return;
          if (confirm(`'${groupName}' 그룹을 만든 사람을 ${next.display_name} 님으로 바꿀까요?`)) {
            run({ action: "setOwner", groupId, userId: next.id }, `만든 사람을 ${next.display_name} 님으로 바꿨어요.`);
          } else {
            e.target.value = String(ownerId ?? "");
          }
        }}
        className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-200"
      >
        {ownerId === null && <option value="">(없음)</option>}
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.display_name}
          </option>
        ))}
      </select>
    </label>
  );
}
