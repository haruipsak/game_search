import Link from "next/link";
import type { User } from "@/lib/auth";
import Logo from "./Logo";
import LogoutButton from "./LogoutButton";
import Avatar from "./Avatar";

const LINKS: { href: string; label: string; wideOnly?: boolean }[] = [
  { href: "/library", label: "내 서재" },
  { href: "/search", label: "누가 갖고 있지?" },
  { href: "/friends", label: "그룹" },
  { href: "/gamepass", label: "Game Pass" },
  { href: "/accounts", label: "설정" },
  // 휴대폰에서는 메뉴가 세 줄이 되지 않게 숨긴다 (화면 맨 아래에도 링크가 있다)
  { href: "/guide", label: "가이드", wideOnly: true },
];

export default function Nav({ user }: { user: User }) {
  return (
    <header className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <nav className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" title="홈" className="mr-2 flex items-center gap-2 leading-none font-bold">
          <Logo size={28} />
          같겜
        </Link>
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={`text-sm text-zinc-300 hover:text-white ${l.wideOnly ? "hidden sm:block" : ""}`}>
            {l.label}
          </Link>
        ))}
        <Link href="/profile" title="프로필 설정" className="ml-auto flex items-center gap-2 text-sm text-zinc-400 hover:text-white">
          <Avatar userId={user.id} name={user.display_name} updatedAt={user.avatar_updated_at} size={24} />
          {user.display_name}
        </Link>
        <LogoutButton />
      </nav>
    </header>
  );
}
