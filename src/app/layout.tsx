import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import "./globals.css";
import Nav from "@/components/Nav";
import { getCurrentUser } from "@/lib/auth";

const title = "같겜 · gatgame";
const description = "친구랑 같이 할 게임, 이미 다 갖고 있을지도? 여러 플랫폼 게임 라이브러리를 모아 친구 그룹과 겹치는 게임을 찾는 서비스";

/** 공유 그림에는 전체 주소가 필요하다. SITE_URL 이 없으면 접속한 주소를 쓴다 (페이지를 캐시하지 않아 그 요청에만 쓰인다) */
async function siteUrl(): Promise<URL | undefined> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? "http";
  for (const url of [process.env.SITE_URL?.trim(), host && `${proto}://${host}`]) {
    if (url && URL.canParse(url) && /^https?:/.test(url)) return new URL(url);
  }
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: await siteUrl(),
    title,
    description,
    openGraph: { title, description, siteName: "같겜", locale: "ko_KR", type: "website" },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = { themeColor: "#09090b" };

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
            <span aria-hidden> · </span>
            <Link href="/guide" className="text-zinc-300 underline hover:text-white">
              이용 가이드
            </Link>
          </footer>
        )}
      </body>
    </html>
  );
}
