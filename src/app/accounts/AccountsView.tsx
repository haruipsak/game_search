"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDate, PLATFORM_INFO, PLATFORM_ORDER } from "@/components/platforms";

type Account = {
  id: number;
  platform: string;
  display_name: string | null;
  last_synced_at: number | null;
  last_error: string | null;
  game_count: number;
};
type ManualGame = { id: number; platform: string; title: string };

/** 계정을 여러 개 연결할 수 있는 플랫폼 (서버의 MULTI_ACCOUNT_PLATFORMS 와 맞출 것) */
const MULTI_ACCOUNT = ["steam"];

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";
const A = (p: { href: string; children: React.ReactNode }) => (
  <a href={p.href} target="_blank" rel="noreferrer" className="text-sky-400 underline">
    {p.children}
  </a>
);

function Guide({ platform, epicAuthUrl }: { platform: string; epicAuthUrl: string }) {
  switch (platform) {
    case "steam":
      return (
        <ol className="list-decimal space-y-1 pl-5">
          <li>Steam 프로필 URL, 커스텀 URL 이름, 또는 17자리 SteamID64 중 하나를 입력하세요.</li>
          <li>
            <A href="https://steamcommunity.com/my/edit/settings">Steam 개인정보 설정</A>에서 <b>내 프로필</b>과{" "}
            <b>게임 세부 정보</b>를 <b>공개</b>로 바꿔야 불러올 수 있어요.
          </li>
          <li>스팀 계정이 여러 개면 하나씩 추가하세요. 모든 계정의 게임이 합쳐서 조회돼요.</li>
        </ol>
      );
    case "xbox":
      return (
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            <A href="https://xbl.io">xbl.io (OpenXBL)</A>에 접속해 Xbox(Microsoft) 계정으로 로그인하세요.
          </li>
          <li>프로필 메뉴 → API Keys → Create 로 개인 API 키를 만들고 아래에 붙여넣으세요.</li>
          <li>Xbox는 &quot;플레이 기록이 있는 게임&quot;이 불러와져요 (Game Pass 게임 포함). 무료 플랜은 시간당 호출 수 제한이 있어요.</li>
        </ol>
      );
    case "epic":
      return (
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            <A href={epicAuthUrl}>이 링크</A>를 열어 Epic 계정으로 로그인하세요.
          </li>
          <li>
            JSON 화면이 나오면 <code>authorizationCode</code> 값(32자리)을 복사해 붙여넣으세요. (화면 전체를 붙여넣어도 돼요)
          </li>
          <li>코드는 몇 분 안에 만료되고 1회용이에요. 연결이 끊기면 같은 방법으로 다시 연결하면 돼요.</li>
        </ol>
      );
    case "psn":
      return (
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            <A href="https://store.playstation.com/ko-kr/">PlayStation Store</A>에 로그인하세요.
          </li>
          <li>
            같은 브라우저에서 <A href="https://ca.account.sony.com/api/v1/ssocookie">이 주소</A>를 열면 나오는{" "}
            <code>npsso</code> 값(64자리)을 복사해 붙여넣으세요.
          </li>
          <li>플레이 기록이 있는 PS4/PS5 게임이 불러와져요. 약 2개월 후 만료되면 다시 연결하세요.</li>
        </ol>
      );
    case "nintendo":
      return (
        <p>
          닌텐도는 라이브러리 조회용 공개 API가 없어서 직접 입력해야 해요. 한 줄에 게임 하나씩 붙여넣으면 한꺼번에 추가돼요.
        </p>
      );
  }
  return null;
}

const FIELDS: Record<string, { name: string; placeholder: string; secret?: boolean }> = {
  steam: { name: "profile", placeholder: "https://steamcommunity.com/id/내아이디 또는 7656119..." },
  xbox: { name: "apiKey", placeholder: "OpenXBL API 키", secret: true },
  epic: { name: "code", placeholder: "authorizationCode", secret: true },
  psn: { name: "npsso", placeholder: "npsso 값", secret: true },
};

export default function AccountsView({
  accounts,
  manualGames,
  epicAuthUrl,
}: {
  accounts: Account[];
  manualGames: ManualGame[];
  epicAuthUrl: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string }>>({});

  async function call(platform: string, body: Record<string, unknown>, method = "POST") {
    setBusy(platform);
    setMsg((m) => ({ ...m, [platform]: { ok: true, text: "처리 중... (게임이 많으면 1분 정도 걸릴 수 있어요)" } }));
    const url =
      method === "DELETE" ? `/api/accounts/${platform}?accountId=${body.accountId}` : `/api/accounts/${platform}`;
    const res = await fetch(url, { method, body: method === "POST" ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    let text = data.error ?? "완료";
    if (res.ok && typeof data.count === "number") text = `완료: 게임 ${data.count}개`;
    if (res.ok && typeof data.added === "number") text = `${data.added}개 추가됨`;
    setMsg((m) => ({ ...m, [platform]: { ok: res.ok, text } }));
    router.refresh();
    return res.ok;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {PLATFORM_ORDER.map((p) => {
        const accs = accounts.filter((a) => a.platform === p);
        const multi = MULTI_ACCOUNT.includes(p);
        const info = PLATFORM_INFO[p];
        const field = FIELDS[p];
        const m = msg[p];
        return (
          <section key={p} className="space-y-3 rounded-xl border border-zinc-800 p-4">
            <div className="flex items-center gap-2">
              <span className={`h-3 w-3 rounded-full ${info.color}`} />
              <h2 className="text-lg font-semibold">{info.label}</h2>
              {accs.length > 0 && (
                <span className="text-sm text-zinc-400">
                  {accs.length > 1 && `· 계정 ${accs.length}개 `}· 게임 {accs.reduce((s, a) => s + a.game_count, 0)}개
                </span>
              )}
            </div>

            {p !== "nintendo" &&
              accs.map((acc) => (
                <div key={acc.id} className="space-y-2 rounded-lg bg-zinc-900/60 p-3 text-sm">
                  <p>
                    <span className="font-medium text-zinc-100">{acc.display_name ?? info.label}</span>
                    <span className="text-zinc-400"> · 게임 {acc.game_count}개</span>
                  </p>
                  <p className="text-zinc-400">마지막 동기화: {formatDate(acc.last_synced_at)}</p>
                  {acc.last_error && <p className="text-red-400">⚠ {acc.last_error}</p>}
                  <div className="flex gap-2">
                    <button
                      disabled={!!busy}
                      onClick={() => call(p, { action: "sync", accountId: acc.id })}
                      className={`${btn} bg-white text-black`}
                    >
                      지금 동기화
                    </button>
                    <button
                      disabled={!!busy}
                      onClick={() =>
                        confirm(`${info.label} 계정 '${acc.display_name ?? ""}' 연결을 해제하고 게임 목록을 삭제할까요?`) &&
                        call(p, { accountId: acc.id }, "DELETE")
                      }
                      className={`${btn} border border-zinc-700 text-zinc-300`}
                    >
                      연결 해제
                    </button>
                  </div>
                </div>
              ))}

            <details open={accs.length === 0} className="text-sm text-zinc-300">
              {accs.length > 0 && multi ? (
                <summary className="inline-block cursor-pointer list-none rounded-lg border border-dashed border-zinc-600 px-3 py-1.5 text-zinc-200 hover:border-zinc-400">
                  + 다른 {info.label} 계정 추가
                  <span className="ml-1 text-xs text-zinc-500">(여러 계정의 게임이 합쳐서 조회돼요)</span>
                </summary>
              ) : (
                <summary className="cursor-pointer text-zinc-400">{accs.length === 0 ? "연결 방법" : "다시 연결 / 안내"}</summary>
              )}
              <div className="mt-2 space-y-3">
                <Guide platform={p} epicAuthUrl={epicAuthUrl} />
                {field && (
                  <form
                    className="flex gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const value = new FormData(form).get(field.name);
                      if (await call(p, { action: "link", [field.name]: value })) form.reset();
                    }}
                  >
                    <input
                      name={field.name}
                      required
                      type={field.secret ? "password" : "text"}
                      autoComplete="off"
                      placeholder={field.placeholder}
                      className={input}
                    />
                    <button disabled={!!busy} className={`${btn} shrink-0 bg-white text-black`}>
                      연결
                    </button>
                  </form>
                )}
              </div>
            </details>

            {p === "nintendo" && (
              <form
                className="space-y-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const fd = new FormData(form);
                  if (await call(p, { action: "manual", titles: fd.get("titles"), imageUrl: fd.get("imageUrl") })) form.reset();
                }}
              >
                <textarea
                  name="titles"
                  required
                  rows={4}
                  placeholder={"젤다의 전설 티어스 오브 더 킹덤\n마리오 카트 8 디럭스\n동물의 숲"}
                  className={input}
                />
                <input name="imageUrl" placeholder="이미지 URL (선택, 한 개만 추가할 때)" className={input} />
                <button disabled={!!busy} className={`${btn} bg-white text-black`}>
                  추가
                </button>
              </form>
            )}

            {manualGames.some((g) => g.platform === p) && (
              <details className="text-sm">
                <summary className="cursor-pointer text-zinc-400">직접 추가한 게임 ({manualGames.filter((g) => g.platform === p).length})</summary>
                <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">
                  {manualGames
                    .filter((g) => g.platform === p)
                    .map((g) => (
                      <li key={g.id} className="flex items-center justify-between gap-2 rounded px-2 py-1 hover:bg-zinc-900">
                        <span>{g.title}</span>
                        <button
                          disabled={!!busy}
                          onClick={() => call(p, { action: "deleteGame", gameId: g.id })}
                          className="text-xs text-zinc-500 hover:text-red-400"
                        >
                          삭제
                        </button>
                      </li>
                    ))}
                </ul>
              </details>
            )}

            {m && <p className={`text-sm ${m.ok ? "text-green-400" : "text-red-400"}`}>{m.text}</p>}
          </section>
        );
      })}
    </div>
  );
}
