import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import Nav from "@/components/Nav";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "같겜 · gatgame",
  description: "친구랑 같이 할 게임, 이미 다 갖고 있을지도? 여러 플랫폼 게임 라이브러리를 모아 친구 그룹과 겹치는 게임을 찾는 서비스",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();
  return (
    <html lang="ko" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
        {user && <Nav user={user} />}
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        {user && (
          <footer className="mx-auto max-w-7xl px-4 pt-4 pb-8 text-sm text-zinc-500">
            불편한 점이나 바라는 점이 있나요?{" "}
            <Link href="/feedback" className="text-zinc-300 underline hover:text-white">
              의견 보내기
            </Link>
          </footer>
        )}
      </body>
    </html>
  );
}
