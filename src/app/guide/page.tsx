import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import { Crown } from "@/components/Titles";
import { getCurrentUser } from "@/lib/auth";
import { botInviteUrl, discordBotReady } from "@/lib/discordPlay";
import { listMyGroups } from "@/lib/groups";
import { mailReady } from "@/lib/mail";
import { getAccounts } from "@/lib/queries";
import { TITLE_KEYS, TITLES } from "@/lib/titles";

export const metadata: Metadata = { title: "이용 가이드 · 같겜" };

/** 이용 가이드. 가입 전인 친구에게도 보여줄 수 있게 로그인 없이 열린다. 기능이 바뀌면 여기도 같이 고칠 것 */
export default async function GuidePage({ searchParams }: PageProps<"/guide">) {
  const user = await getCurrentUser();
  // 가입하고 바로 온 사람에게만 환영 인사와 다음 할 일을 보여준다
  const welcome = !!user && (await searchParams).welcome === "1";
  const discord = discordBotReady();
  // 봇을 아무나 넣지 않게 회원에게만 보여준다
  const inviteUrl = user && botInviteUrl();
  const steps = [
    { title: "회원가입", text: "친구에게 받은 초대코드로 가입하면 그 친구의 그룹에 바로 들어가요.", href: "/login", action: "가입하러 가기", done: !!user },
    {
      title: "플랫폼 연결",
      text: "설정에서 쓰는 플랫폼을 연결하면 가진 게임을 불러와요. 연결 방법은 플랫폼마다 화면에 적혀 있어요.",
      href: "/accounts",
      action: "연결하러 가기",
      done: !!user && getAccounts(user.id).length > 0,
    },
    {
      title: "그룹 참여",
      text: "그룹을 만들어 초대코드를 나눠 주거나, 받은 코드로 참여해요. 그룹은 여러 개여도 돼요.",
      href: "/friends",
      action: "그룹 보러 가기",
      done: !!user && listMyGroups(user.id).length > 0,
    },
  ];
  const features = [
    { icon: "📚", title: "내 서재", href: "/library", text: "여러 플랫폼의 게임을 한 목록으로 봐요. 같은 게임은 하나로 합쳐지고, 플레이 시간순이나 최근에 한 순서로 볼 수 있어요." },
    { icon: "🔍", title: "누가 갖고 있지?", href: "/search", text: "게임 이름을 한국어나 영어로 검색하면 누가 어떤 플랫폼에서 갖고 있는지 나와요. 검색하지 않으면 그룹 사람들의 게임을 모두 볼 수 있어요." },
    { icon: "👥", title: "그룹", href: "/friends", text: "같은 그룹 사람의 게임 목록과 프로필을 봐요. 그룹 랭킹과 많이 한 게임 순위도 여기 있어요." },
    { icon: "🟢", title: "Game Pass", href: "/gamepass", text: "지금 Game Pass로 할 수 있는 게임과, 그룹 친구 중 누가 해봤는지 봐요." },
    { icon: "🙋", title: "프로필", href: "/profile", text: "사진, 한 줄 소개, 자주 하는 게임을 꾸미고 친구 코드나 게이머태그를 그룹 사람들과 공유해요." },
    ...(discord
      ? [{ icon: "⏱️", title: "접속 시간 기록", href: "#discord", text: "마비노기처럼 연동이 없는 게임도 Discord의 “○○ 하는 중”을 보고 켜 둔 시간을 재요. 연결하는 방법은 아래에 있어요." }]
      : []),
    { icon: "💬", title: "의견 보내기", href: "/feedback", text: "불편한 점이나 바라는 점을 개발자에게 알려주세요." },
  ];
  const questions = [
    { q: "누가 운영하는 사이트인가요? 주소가 낯설어요.", a: "회사가 아니라 개인이 만들어 자기 NAS(개인 서버)에서 운영해요. 이미 다른 플랫폼에 있는 게임을 또 사고 이마를 친 뒤로 만들었어요. 그래서 주소도 개인 서버용 무료 주소를 써요. 게임 계정의 비밀번호는 묻지 않고, 걱정되는 플랫폼은 연결하지 않아도 돼요." },
    { q: "내 게임은 누가 볼 수 있나요?", a: "같은 그룹 사람만 볼 수 있어요. 홈의 전체 순위에 참여하면 다른 그룹 사람도 내 표시 이름과 순위 기록은 볼 수 있어요. 설정에서 라이브러리 공개를 끄면 게임 목록과 플레이 기록은 나만 보고, 검색과 랭킹에서도 빠져요. 프로필은 같은 그룹 사람에게 계속 보여요." },
    { q: "보여주기 싫은 게임을 숨길 수 있나요?", a: "네. 내 서재에서 게임 그림의 눈 모양을 누르면 나만 볼 수 있어요. 성인 게임과, Steam에서 지워져 성인 게임인지 알 수 없는 게임은 처음부터 숨겨져 있고, 설정에서 보여주도록 바꿀 수 있어요. 숨긴 게임은 그룹 사람들의 화면과 검색, 랭킹에서 빠져요." },
    { q: "새로 산 게임이 안 보여요.", a: "설정에서 그 플랫폼을 동기화하면 나와요. 오류가 떠 있으면 안내대로 다시 연결해 주세요. PlayStation은 약 두 달마다 다시 연결해야 해요." },
    { q: "Steam 게임이 하나도 안 나와요.", a: "Steam 프로필의 공개 설정에서 ‘내 프로필’과 ‘게임 세부 정보’를 모두 공개로 바꾼 뒤 다시 동기화해 주세요." },
    { q: "Xbox나 PlayStation에서 일부 게임이 빠졌어요.", a: "이 플랫폼들은 주로 플레이한 기록이 있는 게임을 알려줘요. 사 두고 한 번도 켜지 않은 게임은 나오지 않을 수 있어요." },
    { q: "닌텐도 게임은 어떻게 넣나요?", a: "닌텐도는 게임 목록을 가져올 방법이 없어 직접 입력해야 해요. 설정에서 한 줄에 하나씩 적으면 한꺼번에 추가돼요." },
    ...(discord
      ? [{ q: "접속 시간이 기록되지 않아요.", a: "연결한 뒤부터 기록해요. Discord 설정에서 활동 공유를 켜고, 상태를 ‘오프라인 표시’로 두지 않았는지 확인해 주세요." }]
      : []),
    ...(mailReady()
      ? [{ q: "비밀번호를 잊으면 어떻게 하나요?", a: "설정에서 이메일을 미리 등록해 두면 로그인 화면의 ‘비밀번호를 잊었어요’에서 새로 정할 수 있어요." }]
      : []),
  ];
  const box = "rounded-xl border border-zinc-800 p-4";

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div className="flex items-center gap-4">
        <Logo size={64} />
        <div>
          <h1 className="text-2xl font-bold">이용 가이드</h1>
          <p className="text-sm text-zinc-400">여러 플랫폼에 흩어진 게임을 모아, 친구와 같이 할 게임을 찾는 곳이에요.</p>
        </div>
      </div>

      {welcome && (
        <section className="space-y-3 rounded-xl border border-violet-700 bg-violet-950/40 p-4">
          <div>
            <h2 className="text-lg font-semibold">{user.display_name}님, 가입을 환영해요!</h2>
            <p className="text-sm break-keep text-zinc-300">이제 쓰는 플랫폼을 연결하면 내 게임을 불러와요. 아래에서 할 수 있는 것을 먼저 둘러봐도 좋아요.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm font-medium">
            <Link href="/accounts" className="rounded-lg bg-white px-4 py-2 text-black">
              플랫폼 연결하기
            </Link>
            <Link href="/" className="rounded-lg border border-zinc-600 px-4 py-2 hover:border-zinc-400">
              홈으로 가기
            </Link>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">시작하기</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className={`${box} flex flex-col gap-2`}>
              <p className="flex items-center gap-2 font-semibold">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs">{i + 1}</span>
                {s.title}
              </p>
              <p className="text-sm break-keep text-zinc-400">{s.text}</p>
              {s.done ? (
                <p className="mt-auto text-sm text-emerald-400">✓ 완료했어요</p>
              ) : (
                (user || i === 0) && (
                  <Link href={s.href} className="mt-auto text-sm text-sky-400 underline">
                    {s.action}
                  </Link>
                )
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">할 수 있는 것</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {features.map((f) => {
            const body = (
              <>
                <p className="flex items-center gap-2 font-semibold">
                  <span aria-hidden>{f.icon}</span>
                  {f.title}
                  {(user || f.href.startsWith("#")) && <span className="ml-auto text-zinc-500" aria-hidden>→</span>}
                </p>
                <p className="mt-1 text-sm break-keep text-zinc-400">{f.text}</p>
              </>
            );
            return (
              <li key={f.title}>
                {user || f.href.startsWith("#") ? (
                  <Link href={f.href} className={`${box} block h-full hover:border-zinc-600`}>
                    {body}
                  </Link>
                ) : (
                  <div className={`${box} h-full`}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {discord && (
        <section id="discord" className="scroll-mt-28 space-y-3">
          <h2 className="text-lg font-semibold">⏱️ Discord 접속 시간 기록하기</h2>
          <p className="text-sm break-keep text-zinc-400">
            같겜 봇이 Discord의 “○○ 하는 중”을 보고 게임을 켜 둔 시간을 재요. 원하는 사람만 연결하면 되고, 연결하지 않아도 다른 기능은 그대로 쓸 수 있어요.
          </p>
          <p className="text-sm font-semibold break-keep">아래 1단계와 2단계를 모두 해야 기록돼요.</p>
          <div className={`${box} space-y-2 text-sm`}>
            <h3 className="font-semibold">1단계. 봇과 같은 서버에 있기</h3>
            <p className="break-keep text-zinc-400">봇이 있는 서버에 이미 들어가 있으면 2단계로 넘어가세요. 아니면 아래 A와 B 중 하나만 하면 돼요.</p>
            <ul className="space-y-1 break-keep text-zinc-400">
              <li><b className="text-zinc-200">A.</b> 같겜 봇이 이미 있는 서버에 들어가기</li>
              <li>
                <b className="text-zinc-200">B.</b> 내가 관리하는 서버에 봇 넣기. 모르는 사람이 있는 서버에 들어가기 싫으면, 혼자 쓰는 서버를 만들어 봇만 넣어도 돼요.{" "}
                {inviteUrl && (
                  <a href={inviteUrl} target="_blank" rel="noreferrer" className="text-sky-400 underline">
                    내 서버에 봇 넣기
                  </a>
                )}
              </li>
            </ul>
            <div className="rounded-lg bg-zinc-900 p-3 break-keep">
              <p className="font-medium">왜 서버에 봇이 있어야 하나요?</p>
              <p className="mt-1 text-zinc-400">
                Discord는 봇과 같은 서버에 있는 사람의 “○○ 하는 중”만 봇에게 보여줘요. 같은 서버에 없으면 계정을 연결해도 봇이 내 게임을 볼 수 없어 시간을 잴 수 없어요. 게임을 그 서버에서 할 필요는 없고, 나와 봇이 함께 들어가 있기만 하면 돼요.
              </p>
            </div>
          </div>
          <div className={`${box} space-y-2 text-sm`}>
            <h3 className="font-semibold">2단계. 내 계정 연결하기</h3>
            <ol className="list-decimal space-y-1 pl-5 break-keep text-zinc-400">
              <li>
                같겜{" "}
                {user ? (
                  <Link href="/accounts#discord" className="text-sky-400 underline">
                    설정
                  </Link>
                ) : (
                  "설정"
                )}
                의 ‘Discord 접속 시간 기록’에서 연결 코드를 받아요. 코드는 10분 동안 쓸 수 있어요.
              </li>
              <li>봇이 있는 서버의 아무 채널에서 /같겜연결 을 입력하고 코드를 넣어요.</li>
              <li>Discord 설정에서 활동 공유를 켜요. 상태가 ‘오프라인 표시’면 기록되지 않아요.</li>
            </ol>
          </div>
          <p className="text-xs break-keep text-zinc-500">
            봇은 대화를 읽지 않고, 연결한 사람의 게임 활동만 저장해요. 설정에서 연결을 끊으면 접속 시간 기록도 지워져요.
          </p>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">👑 그룹 랭킹 칭호</h2>
        <p className="text-sm text-zinc-400">그룹마다 1위에게 칭호를 주고, 프로필 사진에 칭호마다 다른 왕관을 씌워요. 칭호가 여러 개면 왕관을 쌓아 올려요. 홈에서는 모든 그룹을 합친 전체 순위에도 참여할 수 있어요.</p>
        <dl className={`${box} space-y-2 text-sm`}>
          {TITLE_KEYS.filter((k) => k !== "power" || discord).map((k) => (
            <div key={k} className="flex items-center gap-3">
              <dt className="flex w-32 shrink-0 items-center gap-2 font-medium">
                <Crown title={k} size={24} />
                {TITLES[k].name}
              </dt>
              <dd className="break-keep text-zinc-400">{TITLES[k].desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">자주 묻는 질문</h2>
        <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {questions.map((x) => (
            <details key={x.q} className="px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium">{x.q}</summary>
              <p className="mt-2 text-sm break-keep text-zinc-400">{x.a}</p>
            </details>
          ))}
        </div>
      </section>

      {!user && (
        <Link href="/login" className="block rounded-lg bg-white py-2 text-center font-medium text-black">
          로그인 / 회원가입
        </Link>
      )}
    </div>
  );
}
