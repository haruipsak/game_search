import icon from "@/app/icon.svg";

/** 같겜 로고 그림. 탭 아이콘과 같은 파일을 쓴다 */
export default function Logo({ size }: { size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={icon.src} alt="" width={size} height={size} className="shrink-0" />;
}
