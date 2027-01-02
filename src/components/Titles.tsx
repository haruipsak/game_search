import { TITLES, TITLE_KEYS, type TitleKey } from "@/lib/titles";
import Avatar from "./Avatar";

const COLORS: Record<TitleKey, string> = {
  rich: "border-amber-400/60 bg-amber-400/15 text-amber-200",
  collector: "border-violet-400/60 bg-violet-400/15 text-violet-200",
  crazy: "border-rose-400/60 bg-rose-400/15 text-rose-200",
  power: "border-sky-400/60 bg-sky-400/15 text-sky-200",
};

const RINGS: Record<TitleKey, string> = {
  rich: "ring-amber-400",
  collector: "ring-violet-400",
  crazy: "ring-rose-500",
  power: "ring-sky-400",
};

/** 칭호마다 다른 왕관. 작게 봐도 구별되게 색과 윤곽을 모두 다르게 그렸다 */
const CROWNS: Record<TitleKey, React.ReactNode> = {
  // 부자왕: 금화가 달린 황금 왕관
  rich: (
    <g stroke="#92400e" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M4 26 2 12l8 6 6-11 6 11 8-6-2 14Z" fill="#fbbf24" />
      <path d="M4 25h24v4H4Z" fill="#f59e0b" />
      <circle cx="2.8" cy="10.5" r="2.2" fill="#fde68a" />
      <circle cx="29.2" cy="10.5" r="2.2" fill="#fde68a" />
      <circle cx="16" cy="5.5" r="3.2" fill="#fde68a" />
      <circle cx="16" cy="20" r="2.4" fill="#f43f5e" stroke="none" />
    </g>
  ),
  // 수집왕: 보라 왕관 양옆 아래에 게임팩이 삐져나온 불룩한 주머니
  collector: (
    <g strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round">
      <g stroke="#3b0764">
        <path d="M6 11 3.5-4l7 5L16-9l5.5 10 7-5L26 11Z" fill="#a78bfa" />
        <path d="M6 10h20v5H6Z" fill="#7c3aed" />
        <path d="M16-1l3 4.5-3 4.5-3-4.5Z" fill="#67e8f9" />
      </g>
      <g stroke="#451a03">
        <path d="M1 8h6.5v10H1Z" fill="#4ade80" transform="rotate(-16 4 13)" />
        <path d="M24.5 8H31v10h-6.5Z" fill="#f87171" transform="rotate(16 28 13)" />
        <path d="M3 17h9c.5 2 3.5 4 3.5 8 0 3-2 5-5 5h-7c-3 0-5-2-5-5 0-4 4-6 4.5-8Z" fill="#f59e0b" />
        <path d="M20 17h9c.5 2 4.5 4 4.5 8 0 3-2 5-5 5h-7c-3 0-5-2-5-5 0-4 3-6 3.5-8Z" fill="#f59e0b" />
        <path d="M3 17h9M20 17h9" strokeWidth="2.4" />
        <path d="M4.5 24.5h5M7 22v5M22.5 24.5h5M25 22v5" fill="none" strokeWidth="2" />
      </g>
    </g>
  ),
  // 미친왕: 짝짝이 눈이 빙글빙글 돌고 혀를 내민, 뿔이 제멋대로인 왕관
  crazy: (
    <g stroke="#881337" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M4 27 1 11l6 3L9 2l6 8 7-9 1 11 8-6-3 21Z" fill="#f43f5e" />
      <circle cx="9" cy="2.5" r="1.9" fill="#a3e635" />
      <circle cx="22" cy="2" r="1.9" fill="#fde047" />
      <circle cx="30" cy="6.5" r="1.6" fill="#67e8f9" />
      <circle cx="10.5" cy="16.5" r="5.2" fill="#fff" />
      <circle cx="21.8" cy="17" r="3.8" fill="#fff" />
      <path d="M10.5 16.5c.8-1.2 2.2-.2 1.8 1.2-.6 1.9-3.6 1.6-4-.6-.4-2.6 2.4-4.2 4.6-3" fill="none" stroke="#18181b" strokeWidth="1.3" />
      <circle cx="23" cy="15.8" r="1.5" fill="#18181b" stroke="none" />
      <path d="M8 24.5q8 3 16-1" fill="none" stroke="#4c0519" strokeWidth="1.8" />
      <path d="M15.5 25.4v2.1a2.9 2.3 0 0 0 5.8-.3v-2.4Z" fill="#f9a8d4" strokeWidth="1" />
    </g>
  ),
  // 한전 이벤트 왕: 파란 왕관 위에 솟은 송전탑. 작은 크기에서 뭉개지지 않게 철골은 꼭 필요한 선만 그린다
  power: (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 26 2 15l6 5h16l6-5-2 11Z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.2" />
      <g fill="none" stroke="#f1f5f9" strokeWidth="2">
        <path d="M9 25 14 5l2-14 2 14 5 20M8 -1.5h16M4 6.5h24" />
        <path d="M13.5 7 20.5 15 10.5 21M18.5 7 11.5 15 21.5 21" strokeWidth="1.3" />
      </g>
      <g fill="#fde047">
        <circle cx="8" cy="1" r="1.9" />
        <circle cx="24" cy="1" r="1.9" />
        <circle cx="4" cy="9" r="1.9" />
        <circle cx="28" cy="9" r="1.9" />
      </g>
      <path d="M4 25h24v4H4Z" fill="#0284c7" stroke="#0c4a6e" strokeWidth="1.2" />
    </g>
  ),
};

/** 다른 왕관보다 크게 그린 것 (송전탑은 높고, 주머니는 넓다) */
const VIEW_BOX: Partial<Record<TitleKey, string>> = { power: "0 -11 32 41", collector: "-2.5 -10 37 41" };

/** 칭호의 왕관 그림 */
export function Crown({ title, size, className, style }: { title: TitleKey; size: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox={VIEW_BOX[title] ?? "0 0 32 30"} width={size} className={`shrink-0 ${className ?? ""}`} style={style} aria-hidden>
      {CROWNS[title]}
    </svg>
  );
}

/** 이름 옆에 붙는 칭호. group 을 주면 어느 그룹의 칭호인지도 보여준다 */
export function TitleBadge({ title, group }: { title: TitleKey; group?: string }) {
  return (
    <span
      title={TITLES[title].desc}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${COLORS[title]}`}
    >
      <Crown title={title} size={title === "collector" ? 16 : 13} />
      <span>
        {group && <span className="font-normal opacity-80">{group} </span>}
        {TITLES[title].name}
      </span>
    </span>
  );
}

/** 왕관 너비에 대한 높이의 비율 (VIEW_BOX 와 맞출 것) */
const HEIGHT: Record<TitleKey, number> = { rich: 30 / 32, collector: 41 / 37, crazy: 30 / 32, power: 41 / 32 };
/** 위 왕관이 아래 왕관의 뿔에 걸쳐 앉는 정도. 아래 왕관도 무엇인지 알아볼 만큼만 겹친다 */
const STACK_OVERLAP = 0.2;
/** 대충 얹은 것처럼 삐뚤빼뚤하게: 아래부터 기울기(도)와 옆으로 밀린 정도(사진 크기에 대한 비율) */
const WOBBLE = [
  { tilt: -8, shift: 0 },
  { tilt: 13, shift: 0.11 },
  { tilt: -15, shift: -0.08 },
  { tilt: 11, shift: 0.09 },
];

/** 쌓을 왕관들의 자리. extra 는 왕관이 하나일 때보다 더 솟은 높이(px) */
function stackCrowns(titles: TitleKey[], size: number) {
  // 여러 그룹에서 받은 같은 칭호는 한 번만
  const keys = TITLE_KEYS.filter((k) => titles.includes(k));
  const crowns: { title: TitleKey; width: number; bottom: number; tilt: number; shift: number }[] = [];
  let bottom = size * 0.82;
  let extra = 0;
  for (const [i, title] of keys.entries()) {
    const width = size * (title === "collector" ? 0.68 : 0.6) * 0.95 ** i;
    const height = width * HEIGHT[title] * (1 - STACK_OVERLAP);
    crowns.push({ title, width, bottom, tilt: WOBBLE[i].tilt, shift: WOBBLE[i].shift * size });
    bottom += height;
    if (i > 0) extra += height;
  }
  return { crowns, extra: Math.round(extra) };
}

/** 쌓은 왕관이 칸 위로 삐져나가도 위의 글자를 가리지 않게, 칸 바깥에 비워 둘 높이(px) */
export const crownSpace = (titles: TitleKey[], size: number) => stackCrowns(titles, size).extra;

/** 랭킹 1위면 그 칭호의 왕관을 씌운 프로필 사진. 칭호가 여러 개면 TITLE_KEYS 순서대로 아래부터 쌓는다 */
export function CrownedAvatar({ titles, ...props }: { titles: TitleKey[] } & React.ComponentProps<typeof Avatar>) {
  const { crowns } = stackCrowns(titles, props.size ?? 32);
  if (crowns.length === 0) return <Avatar {...props} />;
  return (
    <span
      role="img"
      aria-label={`${crowns.map((c) => TITLES[c.title].name).join(", ")} 왕관`}
      className={`relative inline-flex shrink-0 rounded-full ring-2 ${RINGS[crowns[0].title]}`}
    >
      <Avatar {...props} />
      {crowns
        .map((c) => (
          <Crown
            key={c.title}
            title={c.title}
            size={c.width}
            className="absolute left-1/2 drop-shadow"
            style={{ bottom: c.bottom, transform: `translateX(calc(-50% + ${c.shift}px)) rotate(${c.tilt}deg)` }}
          />
        ))
        .reverse()}
    </span>
  );
}
