import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser, type User } from "./auth";

/** 서버 컴포넌트 페이지용: 비로그인이면 /login 으로 */
export async function pageUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
