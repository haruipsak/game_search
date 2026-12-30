/** GIF 프로필 사진 제한. 브라우저(올리기 전)와 서버가 같이 쓴다 */
export const MAX_GIF_BYTES = 2 * 1024 * 1024;
export const MAX_GIF_SIDE = 1024;

export function gifSize(b: Uint8Array): { width: number; height: number } {
  return { width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
}

/**
 * GIF 에서 첫 장면만 남긴 GIF 를 만든다 ("동작 줄이기"를 켠 사람에게 보여줄 멈춘 그림).
 * 압축을 풀지 않고 블록 구조만 따라가며 첫 장면 뒤를 잘라낸다. 구조가 깨진 파일이면 null
 */
export function firstFrameGif(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (b.length < 13) return null;
  // 색상표 크기: 플래그의 최상위 비트가 켜져 있으면 3 * 2^(n+1) 바이트
  const tableBytes = (flags: number) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  // [길이][데이터]... 가 길이 0 이 나올 때까지 이어진다
  const skipSubBlocks = (at: number) => {
    while (at < b.length && b[at] !== 0) at += b[at] + 1;
    return at + 1;
  };

  let p = 13 + tableBytes(b[10]);
  while (p < b.length) {
    if (b[p] === 0x21) {
      p = skipSubBlocks(p + 2); // 확장 블록 (반복 횟수, 장면 시간 등)
    } else if (b[p] === 0x2c) {
      if (p + 10 > b.length) return null;
      const end = skipSubBlocks(p + 10 + tableBytes(b[p + 9]) + 1);
      if (end > b.length) return null;
      const out = new Uint8Array(end + 1);
      out.set(b.subarray(0, end));
      out[end] = 0x3b; // 파일 끝 표시
      return out;
    } else {
      return null;
    }
  }
  return null;
}
