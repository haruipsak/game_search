import { TITLES, type TitleKey } from "@/lib/titles";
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
  // 수집왕: 보석을 잔뜩 모아 붙인 보라 왕관
  collector: (
    <g stroke="#4c1d95" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M4 26V16h24v10Z" fill="#8b5cf6" />
      <path d="M4 25h24v4H4Z" fill="#6d28d9" />
      <path d="M6.5 6 11 11.5 6.5 18 2 11.5Z" fill="#67e8f9" />
      <path d="M25.5 6 30 11.5 25.5 18 21 11.5Z" fill="#86efac" />
      <path d="M16 1.5 21.5 9 16 18 10.5 9Z" fill="#f9a8d4" />
      <path d="M10.5 9h11M2 11.5h9M21 11.5h9" fill="none" strokeWidth=".8" />
    </g>
  ),
  // 미친왕: 활활 타오르는 왕관
  crazy: (
    <g stroke="#881337" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M4 26C1 20 1 15 4 9c1 3 2 4 4 5 0-5 3-10 9-13-1 5 2 7 4 11 2-1 3-3 3-6 5 6 7 13 4 20Z" fill="#f43f5e" />
      <path d="M9 26c-1-5 1-7 3-10 1 2 2 2 3 2 0-3 1-5 3-7 0 5 6 7 5 15Z" fill="#fbbf24" stroke="none" />
      <path d="M4 25h24v4H4Z" fill="#be123c" />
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

/** 칭호의 왕관 그림. 송전탑은 다른 왕관보다 높다. 칭호 이름이 옆에 같이 있을 때는 읽어 주지 않아도 되게 label 을 비운다 */
export function Crown({ title, size, label, className, style }: { title: TitleKey; size: number; label?: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox={title === "power" ? "0 -11 32 41" : "0 0 32 30"} width={size} className={`shrink-0 ${className ?? ""}`} style={style} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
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
      <Crown title={title} size={13} />
      <span>
        {group && <span className="font-normal opacity-80">{group} </span>}
        {TITLES[title].name}
      </span>
    </span>
  );
}

/** 랭킹 1위면 그 칭호의 왕관을 씌운 프로필 사진. 칭호가 여러 개면 첫 번째 것을 쓴다 (나머지는 배지에 나온다) */
export function CrownedAvatar({ title, ...props }: { title: TitleKey | undefined } & React.ComponentProps<typeof Avatar>) {
  const size = props.size ?? 32;
  if (!title) return <Avatar {...props} />;
  return (
    <span className={`relative inline-flex shrink-0 rounded-full ring-2 ${RINGS[title]}`}>
      <Avatar {...props} />
      <Crown
        title={title}
        size={size * 0.72}
        label={`${TITLES[title].name} 왕관`}
        className="absolute left-1/2 -translate-x-1/2 -rotate-6 drop-shadow"
        style={{ bottom: "80%" }}
      />
    </span>
  );
}
