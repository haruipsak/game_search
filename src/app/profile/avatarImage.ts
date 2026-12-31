/** 프로필 사진으로 올릴 256x256 이미지를 브라우저에서 만든다 */
const AVATAR_SIZE = 256;

/** 이모지 글자 또는 그림 파일 */
export type AvatarArt = { emoji: string } | { src: string };

function newCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE;
  return { canvas, ctx: canvas.getContext("2d")! };
}

/** WebP 를 못 만드는 브라우저(Safari 일부)는 JPEG */
async function toImageBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const toBlob = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.85));
  const webp = await toBlob("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new Error("이미지를 변환하지 못했어요.");
  return jpeg;
}

/** 사진 가운데를 정사각형으로 잘라 줄인다 */
export async function resizeAvatar(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const { canvas, ctx } = newCanvas();
  ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  bmp.close();
  return toImageBlob(canvas);
}

/** 배경색 위에 이모지를 그린다. 그림으로 저장하므로 고른 사람 화면의 모양이 모두에게 똑같이 보인다 */
export async function emojiAvatar(art: AvatarArt, color: string): Promise<Blob> {
  const { canvas, ctx } = newCanvas();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  if ("src" in art) {
    const img = new Image();
    img.src = art.src;
    await img.decode();
    const size = AVATAR_SIZE * 0.75;
    ctx.drawImage(img, (AVATAR_SIZE - size) / 2, (AVATAR_SIZE - size) / 2, size, size);
    return toImageBlob(canvas);
  }
  ctx.fillStyle = "#000";
  ctx.font = `${AVATAR_SIZE * 0.55}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  // 글꼴마다 여백이 달라서, 실제로 그려지는 영역을 기준으로 가운데에 맞춘다
  const m = ctx.measureText(art.emoji);
  const x = (AVATAR_SIZE - m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 2;
  const y = (AVATAR_SIZE - m.actualBoundingBoxDescent + m.actualBoundingBoxAscent) / 2;
  ctx.fillText(art.emoji, x, y);
  return toImageBlob(canvas);
}
