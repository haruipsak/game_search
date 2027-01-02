import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { HttpError, requireUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { handle, readJson } from "@/lib/api";
import { updateProfile, type ProfileInput } from "@/lib/profile";

/** 내 정보 수정: 표시이름, 라이브러리·성인 게임 공개 여부, 전체 순위 참여, 비밀번호, 프로필(소개·게임 닉네임·자주 하는 게임) */
export const PATCH = handle(async (req: Request) => {
  const user = await requireUser();
  const body = await readJson<
    { displayName?: string; isPublic?: boolean; showAdult?: boolean; siteRanking?: boolean; currentPassword?: string; newPassword?: string } & ProfileInput
  >(req);
  updateProfile(user.id, body); // 소개, 게임 닉네임, 자주 하는 게임 (들어온 항목만 바뀜)
  const db = getDb();

  if (typeof body.displayName === "string") {
    const name = body.displayName.trim().slice(0, 30);
    if (!name) throw new HttpError(400, "표시 이름을 입력하세요.");
    db.prepare("UPDATE users SET display_name = ? WHERE id = ?").run(name, user.id);
  }
  if (typeof body.isPublic === "boolean") {
    db.prepare("UPDATE users SET is_public = ? WHERE id = ?").run(body.isPublic ? 1 : 0, user.id);
  }
  if (typeof body.showAdult === "boolean") {
    db.prepare("UPDATE users SET show_adult = ? WHERE id = ?").run(body.showAdult ? 1 : 0, user.id);
  }
  if (typeof body.siteRanking === "boolean") {
    db.prepare("UPDATE users SET site_ranking = ? WHERE id = ?").run(body.siteRanking ? 1 : 0, user.id);
  }
  if (body.newPassword) {
    if (body.newPassword.length < 8) throw new HttpError(400, "비밀번호는 8자 이상이어야 합니다.");
    const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as { password_hash: string };
    if (!verifyPassword(body.currentPassword ?? "", row.password_hash)) throw new HttpError(400, "현재 비밀번호가 틀렸습니다.");
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(body.newPassword), user.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
  }
  return NextResponse.json({ ok: true });
});
