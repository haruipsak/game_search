/** 서버가 켜질 때 한 번 실행된다: 게임 이름 사전 준비, 기존 계정 자동 동기화, Discord 봇 시작(토큰이 있을 때) */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { migrateGameNames } = await import("./lib/gameNames");
  const { startGameNameUpdates } = await import("./lib/gameLookup");
  const { startAutoSync } = await import("./lib/autoSync");
  const { startDiscordBot } = await import("./lib/discordBot");
  migrateGameNames();
  startGameNameUpdates();
  startAutoSync();
  startDiscordBot();
}
