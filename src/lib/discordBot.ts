import "server-only";
import { setMeta } from "./db";
import { closeStaleSessions, linkByCode, trackedDiscordIds, trackPlaying, unlinkByDiscordId, type PlayingGame } from "./discordPlay";

/**
 * Discord Gateway 에 접속해 게임 활동을 받는 봇.
 * 끊기면 이어받기(resume) 없이 새로 접속한다. 접속할 때마다 모든 사람의 현재 상태를 다시 받으므로 놓친 변화가 바로잡힌다.
 */
const GATEWAY = "wss://gateway.discord.gg/?v=10&encoding=json";
const API = "https://discord.com/api/v10";
const INTENTS = (1 << 0) | (1 << 8); // GUILDS, GUILD_PRESENCES
const TICK_MS = 60_000;
/** 서버를 나간 사람은 꺼졌다는 소식이 오지 않는다. 계속 켜져 있는 것으로 남지 않게 주기적으로 새로 접속한다 */
const REFRESH_MS = 6 * 3600_000;
const MAX_RETRY_MS = 5 * 60_000;
/** 설정이 잘못돼 바로 다시 해도 소용없는 종료 코드 */
const CONFIG_ERRORS: Record<number, string> = {
  4004: "봇 토큰이 올바르지 않아요. DISCORD_BOT_TOKEN 을 확인하세요.",
  4014: "Discord 개발자 페이지의 Bot 메뉴에서 Presence Intent 를 켜야 해요.",
};
const CONFIG_RETRY_MS = 10 * 60_000;

const COMMANDS = [
  {
    name: "같겜연결",
    description: "같겜 계정을 연결하고 게임 접속 시간을 기록해요",
    contexts: [0],
    options: [{ type: 3, name: "코드", description: "같겜 설정에서 받은 연결 코드", required: true, max_length: 20 }],
  },
  { name: "같겜해제", description: "같겜 연결을 끊고 접속 시간 기록을 지워요", contexts: [0] },
];

type Presence = { user: { id: string }; guild_id?: string; activities?: { type: number; name?: string; timestamps?: { start?: number } }[] };
type Interaction = {
  id: string;
  token: string;
  type: number;
  data?: { name: string; options?: { name: string; value: unknown }[] };
  member?: { user: { id: string; username: string } };
};
type Payload = { op: number; d: unknown; s: number | null; t: string | null };

const gamesOf = (p: Presence): PlayingGame[] =>
  (p.activities ?? []).filter((a) => a.type === 0 && a.name).map((a) => ({ name: a.name!, start: a.timestamps?.start }));

function api(token: string, method: string, path: string, body: unknown) {
  return fetch(API + path, {
    method,
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json", "User-Agent": "DiscordBot (private, 1.0)" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

/** 관리자 페이지에 보여줄 상태. 빈 문자열이면 정상 */
function setStatus(error: string) {
  setMeta("discord_bot_error", error);
  if (error) console.error(`Discord 봇: ${error}`);
}

/** 한 번의 접속. 끊기면 다음 접속까지 기다릴 시간을 onEnd 로 알려준다 (정상으로 접속했었는지도 함께) */
function connect(token: string, onEnd: (configError: boolean, wasReady: boolean) => void) {
  const ws = new WebSocket(GATEWAY);
  /** 서버별로 지금 게임을 켜 둔 사람. 메모리에만 두고, 기록을 켠 사람만 DB 에 저장한다 */
  const playing = new Map<string, Map<string, PlayingGame[]>>();
  const openedAt = Date.now();
  let readyAt = 0;
  let seq: number | null = null;
  let acked = true;
  let ended = false;
  const timers: NodeJS.Timeout[] = [];

  function end(code?: number) {
    if (ended) return;
    ended = true;
    timers.forEach(clearTimeout);
    try {
      ws.close(4000);
    } catch {}
    const problem = code === undefined ? undefined : CONFIG_ERRORS[code];
    if (problem) setStatus(problem);
    else if (!readyAt) setStatus(`Discord 에 접속하지 못했어요. 자동으로 다시 시도해요.${code ? ` (코드 ${code})` : ""}`);
    onEnd(!!problem, readyAt > 0);
  }

  const send = (op: number, d: unknown) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ op, d }));

  function heartbeat() {
    if (!acked) return end(); // 답이 없으면 끊긴 연결
    acked = false;
    send(1, seq);
  }

  function tick() {
    const now = Date.now();
    if (now - openedAt > (readyAt ? REFRESH_MS : TICK_MS)) return end();
    if (!readyAt) return;
    for (const id of trackedDiscordIds()) {
      for (const users of playing.values()) trackPlaying(id, users.get(id) ?? [], false, now);
    }
    // 접속 직후에는 아직 상태를 다 받지 못했을 수 있다
    if (now - readyAt >= TICK_MS) closeStaleSessions(now);
  }

  async function onInteraction(i: Interaction) {
    const user = i.member?.user;
    if (i.type !== 2 || !user) return;
    let content: string;
    try {
      if (i.data?.name === "같겜연결") content = linkByCode(user.id, user.username, String(i.data.options?.[0]?.value ?? ""));
      else if (i.data?.name === "같겜해제") content = unlinkByDiscordId(user.id);
      else return;
    } catch (e) {
      console.error("Discord 명령 처리 실패", e);
      content = "오류가 났어요. 잠시 후 다시 해주세요.";
    }
    // flags 64: 입력한 사람에게만 보이는 답장
    const res = await api(token, "POST", `/interactions/${i.id}/${i.token}/callback`, { type: 4, data: { content, flags: 64 } });
    if (!res.ok) console.error(`Discord 명령 답장 실패: HTTP ${res.status}`);
  }

  async function onReady(appId: string) {
    readyAt = Date.now();
    setMeta("discord_app_id", appId);
    setStatus("");
    const res = await api(token, "PUT", `/applications/${appId}/commands`, COMMANDS);
    if (!res.ok) setStatus(`Discord 명령을 등록하지 못했어요. (HTTP ${res.status})`);
  }

  function onDispatch(type: string, d: unknown): Promise<void> | void {
    switch (type) {
      case "READY":
        return onReady((d as { application: { id: string } }).application.id);
      case "GUILD_CREATE": {
        const g = d as { id: string; presences?: Presence[] };
        const users = new Map((g.presences ?? []).map((p) => [p.user.id, gamesOf(p)]));
        playing.set(g.id, users);
        for (const id of trackedDiscordIds()) trackPlaying(id, users.get(id) ?? [], true);
        return;
      }
      case "GUILD_DELETE":
        playing.delete((d as { id: string }).id);
        return;
      case "PRESENCE_UPDATE": {
        const p = d as Presence;
        const users = playing.get(p.guild_id ?? "");
        if (!users) return;
        const games = gamesOf(p);
        // 방금까지 켜져 있던 게임은 지금 시각까지 세고, 새 상태로 바꾼다
        trackPlaying(p.user.id, users.get(p.user.id) ?? []);
        if (games.length) users.set(p.user.id, games);
        else users.delete(p.user.id);
        trackPlaying(p.user.id, games);
        return;
      }
      case "INTERACTION_CREATE":
        return onInteraction(d as Interaction);
    }
  }

  const logError = (e: unknown) => console.error("Discord 봇 오류:", e instanceof Error ? `${e.name}: ${e.message}` : e);

  ws.onmessage = async (ev) => {
    if (ended) return;
    try {
      const m = JSON.parse(String(ev.data)) as Payload;
      if (m.s !== null && m.s !== undefined) seq = m.s;
      if (m.op === 10) {
        const every = (m.d as { heartbeat_interval: number }).heartbeat_interval;
        timers.push(
          setTimeout(() => {
            heartbeat();
            if (!ended) timers.push(setInterval(heartbeat, every));
          }, every * Math.random()),
        );
        send(2, { token, intents: INTENTS, properties: { os: "linux", browser: "gatgame", device: "gatgame" } });
      } else if (m.op === 11) acked = true;
      else if (m.op === 1) send(1, seq);
      else if (m.op === 7 || m.op === 9) end();
      else if (m.op === 0 && m.t) await onDispatch(m.t, m.d);
    } catch (e) {
      logError(e);
    }
  };
  ws.onclose = (ev) => end(ev.code);
  ws.onerror = () => end();
  timers.push(
    setInterval(() => {
      try {
        tick();
      } catch (e) {
        logError(e);
      }
    }, TICK_MS),
  );
}

export function startDiscordBot() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  const g = globalThis as { __discordBot?: boolean };
  if (!token || g.__discordBot) return;
  g.__discordBot = true;
  let retry = 0;
  const run = () => {
    try {
      connect(token, (configError, wasReady) => {
        retry = wasReady ? 0 : retry + 1;
        // 여러 번 실패할수록 천천히 다시 시도한다 (하루 접속 횟수 제한이 있음)
        setTimeout(run, configError ? CONFIG_RETRY_MS : Math.min(5000 * 2 ** retry, MAX_RETRY_MS));
      });
    } catch (e) {
      console.error("Discord 봇을 시작하지 못했습니다.", e instanceof Error ? e.name : "");
      setTimeout(run, MAX_RETRY_MS);
    }
  };
  run();
}
