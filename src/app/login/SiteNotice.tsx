"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const SEEN = "site_notice_seen";

/** 사실만 적을 것. 플랫폼 연결 방식(platforms/)이나 저장하는 정보(ConsentDialog)가 바뀌면 여기도 같이 고친다 */
const SECTIONS: { title: string; text: string }[] = [
  {
    title: "왜 만들었나요?",
    text: "게임을 새로 샀는데, 알고 보니 다른 플랫폼 라이브러리에 이미 있더라고요. 이마를 빡 쳤습니다… 🤦 그래서 흩어진 게임을 한곳에서 보고, 친구와 같이 할 게임도 찾을 수 있게 만들었어요. 초대받은 사람끼리 쓰고, 광고나 결제는 없어요.",
  },
  {
    title: "왜 주소가 낯선가요?",
    text: "회사가 아니라 개인이 자기 NAS(개인 서버)에서 직접 운영하는 사이트예요. 주소도 개인 서버용 무료 주소(duckdns.org)를 써서 낯설게 보일 수 있어요.",
  },
  {
    title: "게임 계정이 위험하지 않나요?",
    text: "게임 계정의 비밀번호는 묻지 않아요. Steam은 공개된 프로필 주소만 있으면 돼요. Xbox, Epic, PlayStation은 게임 목록을 읽기 위한 연결 코드나 키를 받아 암호화해서 저장해요. 비밀번호만큼 중요한 값이니, 걱정되면 연결하지 않아도 괜찮아요.",
  },
  {
    title: "그래도 걱정된다면",
    text: "같겜 비밀번호는 다른 곳에서 쓰지 않는 것으로 정해 주세요. 초대해 준 친구에게 먼저 물어봐도 좋고, 가입한 뒤에도 설정에서 언제든 연결을 끊거나 탈퇴할 수 있어요.",
  },
];

// 저장소를 막아 둔 브라우저에서는 닫은 것을 기억하지 못할 뿐, 화면은 그대로 쓸 수 있어야 한다
function seen(): boolean {
  try {
    return localStorage.getItem(SEEN) === "1";
  } catch {
    return false;
  }
}

/** 처음 온 사람에게 이 사이트가 어떤 곳인지 알려주는 안내. 한 번 닫으면 다시 뜨지 않고, 아래 링크로 다시 볼 수 있다 */
export default function SiteNotice() {
  const first = useSyncExternalStore(
    () => () => {},
    () => !seen(),
    () => false,
  );
  const [open, setOpen] = useState<boolean | null>(null);

  function close() {
    try {
      localStorage.setItem(SEEN, "1");
    } catch {}
    setOpen(false);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-zinc-400 hover:text-white">
        누가 만든 사이트인가요?
      </button>
      {(open ?? first) && <NoticeDialog onClose={close} />}
    </>
  );
}

function NoticeDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    okRef.current?.focus(); // 그냥 두면 본문에 초점이 가서 테두리가 생긴다
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="notice-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-zinc-800 bg-zinc-950 text-left text-zinc-100 backdrop:bg-black/70"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="space-y-1 p-5 pb-3">
          <h2 id="notice-title" className="text-lg font-semibold">
            처음 오셨나요? 👋
          </h2>
          <p className="text-sm break-keep text-zinc-400">주소가 낯설어 놀라셨을 것 같아, 어떤 곳인지 먼저 알려드려요.</p>
        </div>
        <div tabIndex={0} className="space-y-4 overflow-y-auto border-y border-zinc-800 px-5 py-4 text-sm">
          {SECTIONS.map((s) => (
            <section key={s.title} className="space-y-1">
              <h3 className="font-medium">{s.title}</h3>
              <p className="break-keep text-zinc-400">{s.text}</p>
            </section>
          ))}
        </div>
        <div className="p-4">
          <button ref={okRef} type="button" onClick={onClose} className="w-full rounded-lg bg-white py-2 text-sm font-medium text-black">
            확인했어요
          </button>
        </div>
      </div>
    </dialog>
  );
}
