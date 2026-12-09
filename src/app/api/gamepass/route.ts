import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle } from "@/lib/api";
import { refreshGamePassCatalog } from "@/lib/platforms/gamepass";

/** Game Pass 카탈로그 강제 새로고침 (관리자) */
export const POST = handle(async () => {
  const user = await requireUser();
  if (!user.is_admin) throw new HttpError(403, "관리자만 가능합니다.");
  await refreshGamePassCatalog(true);
  return NextResponse.json({ ok: true });
});
