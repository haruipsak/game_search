/** 서버가 켜질 때 한 번 실행된다. 봇 토큰이 있으면 Discord 접속 시간 기록을 시작한다 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { startDiscordBot } = await import("./lib/discordBot");
  startDiscordBot();
}
