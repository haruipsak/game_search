"use client";

import { useEffect, useRef, useState } from "react";

/** 수집·공유하는 정보가 바뀌면 이 문구도 같이 고칠 것 (db.ts 스키마, groups.ts 공개 범위, admin.ts) */
const NOTICE: { title: string; items: string[] }[] = [
  {
    title: "가입할 때 받는 정보",
    items: ["아이디, 표시 이름, 비밀번호 (비밀번호는 원래 값을 알 수 없게 해시로 저장해요)", "이메일은 선택이에요. 설정에서 등록하면 비밀번호 찾기에만 쓰고, 인증번호를 보낼 때 메일 발송 서비스(Gmail 등)에 전달돼요"],
  },
  {
    title: "이용하면서 저장되는 정보",
    items: [
      "대량 가입과 초대코드 악용을 막기 위한 접속 IP (가입할 때 서버 메모리에 최대 하루 동안만 두고, 계정과 연결하지 않아요)",
      "게임 계정을 연결하면: 플랫폼 계정 ID·닉네임, 게임 목록, 플레이 시간, 최근 플레이 날짜",
      "Xbox·Epic·PlayStation 연결용 API 키·토큰 (암호화해서 저장해요)",
      "직접 입력하면: 프로필 사진, 한 줄 소개, 자주 하는 게임, 친구 추가 정보, 개발자에게 보낸 의견",
      "Discord를 연결하면: Discord 계정 ID·이름, 게임별 최장·누적 접속 시간과 마지막으로 한 날 (접속 중에는 시작 시각도 잠시 저장해요)",
      "로그인 유지를 위한 쿠키 (30일), 로그인 시도 제한을 위한 접속 IP (로그인에 실패했을 때만 서버 메모리에 임시 보관)",
    ],
  },
  {
    title: "어디에 쓰고, 누가 볼 수 있나요?",
    items: [
      "로그인, 게임 목록 불러오기, 그룹 친구와 라이브러리를 공유하는 데 써요.",
      "같은 그룹 사람은 내 프로필과 게임 목록, 플레이 기록, Discord 접속 시간을 볼 수 있어요. 게임 목록과 기록은 가입 후 설정에서 비공개로 바꿀 수 있지만, 프로필은 계속 보여요.",
      "홈의 전체 순위는 직접 참여한 사람만 나와요. 참여하면 다른 그룹 사람도 내 표시 이름과 순위 기록(게임 수, 플레이 시간, 접속 시간)을 볼 수 있어요.",
      "Steam이 성인용으로 분류했거나, Steam에서 지워져 확인할 수 없는 게임은 직접 켜기 전에는 그룹 사람에게 보이지 않아요. 다른 게임도 하나씩 숨길 수 있어요. 자동 분류가 틀리거나 빠질 수 있으니 내 서재에서 확인해 주세요.",
      "사이트 관리자는 아이디, 표시 이름, 가입일, 속한 그룹, 연결한 플랫폼, 게임 수, 보낸 의견을 볼 수 있어요.",
      "개발자에게 의견을 보내면 이름, 아이디, 내용이 개발자의 Discord 채널로도 전달될 수 있어요.",
    ],
  },
  {
    title: "언제까지 보관하나요?",
    items: [
      "탈퇴할 때까지 보관해요. 설정 화면의 '가입 탈퇴'로 언제든 바로 지울 수 있어요. 서버 백업에는 새 백업으로 교체될 때까지 남을 수 있어요.",
      "Discord로 전달된 의견은 탈퇴해도 자동으로 지워지지 않아요.",
      "게임 계정 연결을 해제하면 그 계정의 게임 목록과 토큰은 바로 지워져요. Discord 연결을 끊으면 접속 시간 기록도 지워져요.",
    ],
  },
];

const btn = "flex-1 rounded-lg py-2 text-sm font-medium";

/** 회원가입 전 개인정보 안내. 동의해야 가입 화면으로 넘어가고, 거부하면 인사말만 보여준다 */
export default function ConsentDialog({ onAgree, onClose }: { onAgree: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="consent-title"
      onCancel={(e) => {
        // Esc: 동의하지 않은 채로 닫기
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-100 backdrop:bg-black/70"
    >
      {declined ? (
        <div className="space-y-5 p-6 text-center">
          <p id="consent-title" role="status" className="font-semibold sm:text-lg">
            어쩔 수 없죠, 다음에 이용해주세요!😭
          </p>
          <button type="button" autoFocus onClick={onClose} className={`${btn} w-full bg-white text-black`}>
            닫기
          </button>
        </div>
      ) : (
        <div className="flex max-h-[85dvh] flex-col">
          <div className="space-y-1 p-5 pb-3">
            <h2 id="consent-title" className="text-lg font-semibold">
              가입 전에 확인해 주세요
            </h2>
            <p className="text-sm text-zinc-400">같겜은 아래 정보를 저장하고 사용해요. 동의해야 가입할 수 있어요.</p>
          </div>
          <div tabIndex={0} className="space-y-4 overflow-y-auto border-y border-zinc-800 px-5 py-4 text-sm">
            {NOTICE.map((s) => (
              <section key={s.title} className="space-y-1">
                <h3 className="font-medium">{s.title}</h3>
                <ul className="list-disc space-y-1 pl-5 text-zinc-400">
                  {s.items.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <div className="flex gap-2 p-4">
            <button type="button" onClick={() => setDeclined(true)} className={`${btn} border border-zinc-700`}>
              거부
            </button>
            <button type="button" onClick={onAgree} className={`${btn} bg-white text-black`}>
              동의
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
