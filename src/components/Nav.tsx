import Link from "next/link";
import type { User } from "@/lib/auth";
import LogoutButton from "./LogoutButton";

const LINKS = [
  { href: "/", label: "내 라이브러리" },
  { href: "/search", label: "누가 갖고 있지?" },
  { href: "/friends", label: "친구들" },
  { href: "/gamepass", label: "Game Pass" },
  { href: "/accounts", label: "계정 연결" },
];

export default function Nav({ user }: { user: User }) {
  return (
    <header className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <nav className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" className="mr-2 font-bold">
          🎮 Game Search
        </Link>
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="text-sm text-zinc-300 hover:text-white">
            {l.label}
          </Link>
        ))}
        <span className="ml-auto text-sm text-zinc-400">{user.display_name}</span>
        <LogoutButton />
      </nav>
    </header>
  );
}
