import { TITLES, type TitleKey } from "@/lib/titles";
import Avatar from "./Avatar";

const COLORS: Record<TitleKey, string> = {
  rich: "border-amber-400/60 bg-amber-400/15 text-amber-200",
  collector: "border-violet-400/60 bg-violet-400/15 text-violet-200",
  crazy: "border-rose-400/60 bg-rose-400/15 text-rose-200",
  power: "border-sky-400/60 bg-sky-400/15 text-sky-200",
};

/** 이름 옆에 붙는 칭호. group 을 주면 어느 그룹의 칭호인지도 보여준다 */
export function TitleBadge({ title, group }: { title: TitleKey; group?: string }) {
  return (
    <span
      title={TITLES[title].desc}
      className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${COLORS[title]}`}
    >
      {group && <span className="font-normal opacity-80">{group} </span>}
      {TITLES[title].name}
    </span>
  );
}

/** 랭킹 1위면 왕관을 씌운 프로필 사진 */
export function CrownedAvatar({ crowned, ...props }: { crowned: boolean } & React.ComponentProps<typeof Avatar>) {
  const size = props.size ?? 32;
  if (!crowned) return <Avatar {...props} />;
  return (
    <span className="relative inline-flex shrink-0 rounded-full ring-2 ring-amber-400">
      <Avatar {...props} />
      <svg
        viewBox="0 0 32 24"
        width={size * 0.72}
        className="absolute left-1/2 -translate-x-1/2 -rotate-6 drop-shadow"
        style={{ bottom: "82%" }}
        role="img"
        aria-label="랭킹 1위"
      >
        <path d="M3 20 1 6l8 6 7-11 7 11 8-6-2 14Z" fill="#fbbf24" stroke="#92400e" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M3 20h26v3H3Z" fill="#f59e0b" stroke="#92400e" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="16" cy="14" r="2.2" fill="#f43f5e" />
        <circle cx="8.5" cy="15.5" r="1.5" fill="#38bdf8" />
        <circle cx="23.5" cy="15.5" r="1.5" fill="#38bdf8" />
      </svg>
    </span>
  );
}
