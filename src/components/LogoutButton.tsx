"use client";

import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();
  return (
    <button
      className="text-sm text-zinc-400 hover:text-white"
      onClick={async () => {
        await fetch("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) });
        router.push("/login");
        router.refresh();
      }}
    >
      로그아웃
    </button>
  );
}
