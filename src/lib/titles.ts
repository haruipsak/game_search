/** 그룹 랭킹 1위에게 주는 칭호 */
export const TITLES = {
  rich: { name: "부자왕", desc: "게임을 제일 많이 가진 사람" },
  collector: { name: "수집왕", desc: "사놓고 안 한 게임이 제일 많은 사람" },
  crazy: { name: "미친왕", desc: "플레이 시간이 제일 긴 사람" },
} as const;

export type TitleKey = keyof typeof TITLES;
export const TITLE_KEYS = Object.keys(TITLES) as TitleKey[];
