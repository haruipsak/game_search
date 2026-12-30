/** 프로필 사진 (GIF 는 움직이고, 기기에서 "동작 줄이기"를 켠 사람에게는 멈춘 그림). 없으면 이름 첫 글자로 동그라미를 그린다 */
export default function Avatar({
  userId,
  name,
  updatedAt,
  size = 32,
}: {
  userId: number;
  name: string;
  updatedAt: number | null | undefined;
  size?: number;
}) {
  const style = { width: size, height: size };
  if (updatedAt) {
    const src = `/api/avatar/${userId}?v=${updatedAt}`;
    return (
      <picture className="contents">
        <source className="hidden" media="(prefers-reduced-motion: reduce)" srcSet={`${src}&still=1`} />
        <img src={src} alt="" style={style} className="shrink-0 rounded-full bg-zinc-800 object-cover" />
      </picture>
    );
  }
  return (
    <span
      style={{ ...style, fontSize: size * 0.45 }}
      className="flex shrink-0 items-center justify-center rounded-full bg-zinc-700 font-semibold text-zinc-200"
      aria-hidden
    >
      {[...name.trim()][0]?.toUpperCase() ?? "?"}
    </span>
  );
}
