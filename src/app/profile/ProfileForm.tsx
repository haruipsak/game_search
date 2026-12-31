"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import { TAG_FIELDS, type Tags } from "@/components/GamerTags";
import { emojiAvatar, resizeAvatar } from "./avatarImage";
import EmojiPicker from "./EmojiPicker";
import { MAX_GIF_BYTES } from "@/lib/gif";

type Game = { title_norm: string; title: string };
type Fav = { title_norm: string; title: string };

const MAX_FAVORITES = 6;
const input = "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm";
const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";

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
  const [pickingEmoji, setPickingEmoji] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [nameValue, setName] = useState(name);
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

  async function uploadAvatar(makeImage: () => Promise<Blob>, failText: string) {
    setBusy(true);
    setMsg(null);
    try {
      const blob = await makeImage();
      const res = await fetch("/api/me/avatar", { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
      const data = await res.json().catch(() => ({}));
      setMsg({ ok: res.ok, text: res.ok ? "프로필 사진을 바꿨어요." : (data.error ?? "올리지 못했어요.") });
      if (res.ok) setPickingEmoji(false);
      router.refresh();
    } catch {
      setMsg({ ok: false, text: failText });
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
      body: JSON.stringify({ displayName: nameValue, bio: bioValue, gamerTags: tagValues, favorites: favs.map((f) => f.title_norm) }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg({ ok: res.ok, text: res.ok ? "프로필을 저장했어요." : (data.error ?? "저장하지 못했어요.") });
    router.refresh();
  }

  return (
    <section className="space-y-4 rounded-xl border border-zinc-800 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar userId={userId} name={name} updatedAt={avatarUpdatedAt} size={64} />
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.type === "image/gif" && file.size > MAX_GIF_BYTES) {
              e.target.value = "";
              return setMsg({ ok: false, text: "GIF는 2MB까지 올릴 수 있어요." });
            }
            // GIF 는 줄이면 멈춘 그림이 되므로 원본 그대로 올린다
            uploadAvatar(
              async () => (file.type === "image/gif" ? file : resizeAvatar(file)),
              "이 사진은 읽을 수 없어요. JPG나 PNG 사진으로 다시 골라주세요.",
            );
          }}
        />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={`${btn} bg-white text-black`}>
          사진 올리기
        </button>
        <button
          type="button"
          aria-expanded={pickingEmoji}
          onClick={() => setPickingEmoji((v) => !v)}
          className={`${btn} border border-zinc-700 text-zinc-300`}
        >
          이모지 고르기
        </button>
        {avatarUpdatedAt && (
          <button type="button" disabled={busy} onClick={removeAvatar} className={`${btn} border border-zinc-700 text-zinc-300`}>
            사진 지우기
          </button>
        )}
      </div>
      <p className="text-xs text-zinc-500">움직이는 GIF도 쓸 수 있어요. (2MB, 가로세로 1024픽셀까지)</p>
      {pickingEmoji && (
        <EmojiPicker
          busy={busy}
          onPick={(art, color) => uploadAvatar(() => emojiAvatar(art, color), "이모지로 바꾸지 못했어요. 다시 시도해 주세요.")}
        />
      )}

      <form onSubmit={save} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">표시 이름</span>
          <input value={nameValue} onChange={(e) => setName(e.target.value)} required maxLength={30} className={input} />
        </label>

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
