/** 프로필 사진. 없으면 이름 첫 글자로 동그라미를 그린다 */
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
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/avatar/${userId}?v=${updatedAt}`}
        alt=""
        style={style}
        className="shrink-0 rounded-full bg-zinc-800 object-cover"
      />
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
