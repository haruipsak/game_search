import "server-only";
import { getDb, getMeta, setMeta, tx } from "../db";
import { learnName } from "../gameNames";
import { chunk, fetchJson, mapLimit } from "./common";

/** Microsoft 공개 카탈로그(로그인 불필요)에서 현재 Game Pass 게임 목록을 가져온다. */
const SIGLS = "https://catalog.gamepass.com/sigls/v2";
const PC_LIST = "fdd9e2a7-0fee-49f6-ad69-4354098401ff";
const CONSOLE_LIST = "f6f1f99f-9b49-4ccd-b3bf-4d9767a77f5e";
const DISPLAY = "https://displaycatalog.mp.microsoft.com/v7.0/products";
const REFRESH_MS = 12 * 3600_000;

async function listIds(listId: string): Promise<string[]> {
  const r = await fetchJson<({ id?: string })[]>(`${SIGLS}?id=${listId}&language=ko-kr&market=KR`, {}, "Game Pass");
  return r.map((x) => x.id).filter((x): x is string => !!x);
}

type Product = {
  ProductId: string;
  LocalizedProperties: { ProductTitle: string; Images: { ImagePurpose: string; Uri: string }[] }[];
};

export async function refreshGamePassCatalog(force = false) {
  const last = Number(getMeta("gamepass_updated_at") ?? 0);
  if (!force && Date.now() - last < REFRESH_MS) return;

  const [pc, consoleIds] = await Promise.all([listIds(PC_LIST), listIds(CONSOLE_LIST)]);
  const pcSet = new Set(pc);
  const consoleSet = new Set(consoleIds);
  const all = [...new Set([...pc, ...consoleIds])];

  const load = async (language: string) =>
    (
      await mapLimit(chunk(all, 20), 4, (ids) =>
        fetchJson<{ Products: Product[] }>(`${DISPLAY}?bigIds=${ids.join(",")}&market=KR&languages=${language}`, {}, "MS Store"),
      )
    ).flatMap((b) => b.Products);
  const products = await load("ko-kr");
  const english = new Map((await load("en-us")).map((p) => [p.ProductId, p.LocalizedProperties[0]?.ProductTitle]));

  tx(() => {
    const db = getDb();
    db.prepare("DELETE FROM gamepass_catalog").run();
    const ins = db.prepare(
      "INSERT OR REPLACE INTO gamepass_catalog(product_id, title, title_norm, image_url, on_pc, on_console) VALUES(?, ?, ?, ?, ?, ?)",
    );
    for (const p of products) {
      const lp = p.LocalizedProperties[0];
      if (!lp) continue;
      const img = lp.Images.find((i) => i.ImagePurpose === "Poster") ?? lp.Images.find((i) => i.ImagePurpose === "BoxArt");
      const name = learnName({ title: lp.ProductTitle, titleEn: english.get(p.ProductId) });
      ins.run(
        p.ProductId,
        name.title,
        name.key,
        img ? `https:${img.Uri}?w=300` : null,
        pcSet.has(p.ProductId) ? 1 : 0,
        consoleSet.has(p.ProductId) ? 1 : 0,
      );
    }
  });
  setMeta("gamepass_updated_at", String(Date.now()));
}
