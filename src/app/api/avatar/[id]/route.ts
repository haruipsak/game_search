import { getCurrentUser } from "@/lib/auth";
import { firstFrameGif } from "@/lib/gif";
import { sharesGroup } from "@/lib/groups";
import { getAvatar } from "@/lib/profile";

/**
 * 프로필 사진. 본인, 같은 그룹 사람, 사이트 관리자(관리자 페이지용)만 볼 수 있다 (그 외에는 사진이 없는 것처럼 404).
 * ?still=1 이면 움직이는 GIF 대신 첫 장면만 보낸다
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const viewer = await getCurrentUser();
  const id = Number((await ctx.params).id);
  const notFound = () => new Response(null, { status: 404 });
  if (!viewer || !Number.isInteger(id) || (!viewer.is_admin && !sharesGroup(viewer.id, id))) return notFound();
  const a = getAvatar(id);
  if (!a) return notFound();
  const still = a.type === "image/gif" && new URL(req.url).searchParams.has("still") ? firstFrameGif(a.data) : null;
  return new Response(Buffer.from(still ?? a.data), {
    headers: {
      "Content-Type": a.type,
      "X-Content-Type-Options": "nosniff",
      // 주소에 ?v=수정시각 을 붙이므로 오래 캐시해도 사진을 바꾸면 새로 받는다. 로그인 사용자 전용이라 private
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
