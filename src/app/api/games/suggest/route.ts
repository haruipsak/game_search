import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/api";
import { suggestGames } from "@/lib/queries";

/** 검색어 자동완성: 나와 같은 그룹 사람들이 가진 게임 중에서 ?q= */
export const GET = handle(async (req: Request) => {
  const user = await requireUser();
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 100);
  return NextResponse.json({ items: suggestGames(q, user.id) });
});
