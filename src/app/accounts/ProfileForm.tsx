"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import { TAG_FIELDS, type Tags } from "@/components/GamerTags";

type Game = { title_norm: string; title: string };
type Fav = { title_norm: string; title: string };

const MAX_FAVORITES = 6;
const AVATAR_SIZE = 256;
const input = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";

/** 가운데를 정사각형으로 잘라 256x256 으로 줄인다. WebP 를 못 만드는 브라우저(Safari 일부)는 JPEG */
async function resizeAvatar(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  bmp.close();
  const toBlob = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.85));
  const webp = await toBlob("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new Error("이미지를 변환하지 못했어요.");
  return jpeg;
}

export default function ProfileForm({
  userId,
  name,
  avatarUpdatedAt,
  bio,
  tags,
  favorites,
  games,
}: {
  userId: number;
  name: string;
  avatarUpdatedAt: number | null;
  bio: string;
  tags: Tags;
  favorites: Fav[];
  games: Game[];
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [bioValue, setBio] = useState(bio);
  const [tagValues, setTags] = useState<Tags>(tags);
  const [favs, setFavs] = useState<Fav[]>(favorites);
  const [q, setQ] = useState("");

  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    const chosen = new Set(favs.map((f) => f.title_norm));
    return games.filter((g) => !chosen.has(g.title_norm) && g.title.toLowerCase().includes(needle)).slice(0, 12);
  }, [q, games, favs]);

  async function uploadAvatar(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const blob = await resizeAvatar(file);
      const res = await fetch("/api/me/avatar", { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
      const data = await res.json().catch(() => ({}));
      setMsg({ ok: res.ok, text: res.ok ? "프로필 사진을 바꿨어요." : (data.error ?? "올리지 못했어요.") });
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "이 사진은 읽을 수 없어요. JPG나 PNG 사진으로 다시 골라주세요." });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeAvatar() {
    setBusy(true);
    const res = await fetch("/api/me/avatar", { method: "DELETE" });
    setBusy(false);
    setMsg({ ok: res.ok, text: res.ok ? "프로필 사진을 지웠어요." : "지우지 못했어요." });
    router.refresh();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ bio: bioValue, gamerTags: tagValues, favorites: favs.map((f) => f.title_norm) }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg({ ok: res.ok, text: res.ok ? "프로필을 저장했어요." : (data.error ?? "저장하지 못했어요.") });
    router.refresh();
  }

  return (
    <section id="profile" className="scroll-mt-20 space-y-4 rounded-xl border border-zinc-800 p-4">
      <div>
        <h2 className="text-lg font-semibold">프로필</h2>
        <p className="text-sm text-zinc-400">같은 그룹 친구들에게 보여요. 친구 추가 정보는 라이브러리를 비공개로 해도 공유돼요.</p>
      </div>

      <div className="flex items-center gap-3">
        <Avatar userId={userId} name={name} updatedAt={avatarUpdatedAt} size={64} />
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])}
        />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={`${btn} bg-white text-black`}>
          사진 올리기
        </button>
        {avatarUpdatedAt && (
          <button type="button" disabled={busy} onClick={removeAvatar} className={`${btn} border border-zinc-700 text-zinc-300`}>
            사진 지우기
          </button>
        )}
      </div>

      <form onSubmit={save} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">한 줄 소개 ({bioValue.length}/100)</span>
          <input
            value={bioValue}
            onChange={(e) => setBio(e.target.value)}
            maxLength={100}
            placeholder="예: 주로 주말 밤에 해요. 협동 게임 좋아해요!"
            className={input}
          />
        </label>

        <div className="space-y-2">
          <p className="text-sm text-zinc-400">친구 추가 정보</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {TAG_FIELDS.map((f) => (
              <label key={f.key} className="flex items-center gap-2 text-sm">
                <span className="w-32 shrink-0 text-zinc-300">{f.label}</span>
                <input
                  value={tagValues[f.key] ?? ""}
                  onChange={(e) => setTags((t) => ({ ...t, [f.key]: e.target.value }))}
                  maxLength={40}
                  placeholder={f.placeholder}
                  autoComplete="off"
                  className={input}
                />
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm text-zinc-400">
            자주 하는 게임 ({favs.length}/{MAX_FAVORITES})
          </p>
          {favs.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {favs.map((f) => (
                <li key={f.title_norm} className="flex items-center gap-1 rounded-full bg-zinc-800 py-1 pl-3 pr-1 text-sm">
                  {f.title}
                  <button
                    type="button"
                    onClick={() => setFavs((list) => list.filter((x) => x.title_norm !== f.title_norm))}
                    className="rounded-full px-1.5 text-zinc-400 hover:text-red-400"
                    aria-label={`${f.title} 빼기`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          {games.length === 0 ? (
            <p className="text-sm text-zinc-500">계정을 연결하면 내 서재의 게임 중에서 고를 수 있어요.</p>
          ) : (
            favs.length < MAX_FAVORITES && (
              <div className="space-y-1">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="내 서재에서 게임 검색" className={input} />
                {matches.length > 0 && (
                  <ul className="max-h-56 overflow-y-auto rounded-lg border border-zinc-800">
                    {matches.map((g) => (
                      <li key={g.title_norm}>
                        <button
                          type="button"
                          onClick={() => {
                            setFavs((list) => [...list, g].slice(0, MAX_FAVORITES));
                            setQ("");
                          }}
                          className="w-full px-3 py-1.5 text-left text-sm hover:bg-zinc-800"
                        >
                          {g.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          )}
        </div>

        <button disabled={busy} className={`${btn} bg-white text-black`}>
          프로필 저장
        </button>
      </form>

      {msg && <p className={`text-sm ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
    </section>
  );
}
