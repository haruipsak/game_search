/** 의견 종류와 길이 제한. 화면과 서버가 같이 쓴다 */
export const FEEDBACK_KINDS = { idea: "개선 제안", bug: "오류 신고", etc: "기타" } as const;
export type FeedbackKind = keyof typeof FEEDBACK_KINDS;
export const MAX_FEEDBACK_LENGTH = 1000;
