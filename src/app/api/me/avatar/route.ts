import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle } from "@/lib/api";
import { MAX_GIF_BYTES } from "@/lib/gif";
import { removeAvatar, setAvatar } from "@/lib/profile";

/** 프로필 사진 올리기: 본문이 이미지 바이트 그대로 (브라우저에서 256x256 으로 줄여서 보냄. GIF 는 움직이게 원본 그대로) */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_GIF_BYTES) throw new HttpError(413, "사진이 너무 커요.");
  setAvatar(user.id, new Uint8Array(await req.arrayBuffer()));
  return NextResponse.json({ ok: true });
});

export const DELETE = handle(async () => {
  const user = await requireUser();
  removeAvatar(user.id);
  return NextResponse.json({ ok: true });
});
