import { NextResponse } from "next/server";
import { HttpError, requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/api";
import { isPlatform } from "@/lib/platforms/common";
import { addManualGames, deleteManualGame, linkAccount, syncAccount, unlinkAccount } from "@/lib/library";

type Ctx = { params: Promise<{ platform: string }> };

async function platformOf(ctx: Ctx) {
  const { platform } = await ctx.params;
  if (!isPlatform(platform)) throw new HttpError(404, "지원하지 않는 플랫폼입니다.");
  return platform;
}

/**
 * body.action:
 *  - link   : 계정 연결 (플랫폼별 입력값)
 *  - sync   : 다시 동기화
 *  - manual : 게임 수동 추가 { titles: string, imageUrl? }
 *  - deleteGame : 수동 추가한 게임 삭제 { gameId }
 */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const platform = await platformOf(ctx);
  const body = await readJson<Record<string, string>>(req);

  switch (body.action) {
    case "link":
      return NextResponse.json(await linkAccount(user.id, platform, body));
    case "sync":
      return NextResponse.json(await syncAccount(user.id, platform));
    case "manual": {
      const titles = String(body.titles ?? "").split(/\r?\n/);
      if (titles.length > 1000) throw new HttpError(400, "한 번에 1000개까지 추가할 수 있습니다.");
      const imageUrl = body.imageUrl && /^https?:\/\//.test(body.imageUrl) ? body.imageUrl : null;
      return NextResponse.json(addManualGames(user.id, platform, titles, imageUrl));
    }
    case "deleteGame":
      return NextResponse.json({ deleted: deleteManualGame(user.id, Number(body.gameId)) });
    default:
      throw new HttpError(400, "알 수 없는 요청입니다.");
  }
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  unlinkAccount(user.id, await platformOf(ctx));
  return NextResponse.json({ ok: true });
});
