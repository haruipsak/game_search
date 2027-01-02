/** 검색 비교용: 대소문자, 띄어쓰기, 기호를 무시한다 ("엘든링" = "엘든 링", "spiderman" = "Spider-Man"). 화면과 서버가 같이 쓴다 */
export function squash(s: string): string {
  return s
    .replace(/[™®©℠]/g, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** names: squash 한 이름들을 줄바꿈으로 이은 것. 정확히 같음 3, 앞부분 2, 중간 1, 없으면 0 */
export function searchScore(names: string, needle: string): number {
  if (!needle) return 0;
  const lines = names.split("\n");
  if (lines.includes(needle)) return 3;
  if (lines.some((n) => n.startsWith(needle))) return 2;
  return lines.some((n) => n.includes(needle)) ? 1 : 0;
}
