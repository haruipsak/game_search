import Link from "next/link";
import type { Profile } from "@/lib/profile";
import type { EarnedTitle } from "@/lib/ranking";
import { CrownedAvatar, TitleBadge } from "./Titles";
import GamerTags from "./GamerTags";

/** 서재 위에 보이는 프로필: 사진, 이름, 한 줄 소개, 친구 추가 정보, 자주 하는 게임 */
export default function ProfileCard({
  userId,
  name,
  profile,
  editable,
  titles = [],
}: {
  userId: number;
  name: string;
  profile: Profile;
  editable?: boolean;
  /** 그룹 랭킹 1위로 받은 칭호 */
  titles?: EarnedTitle[];
}) {
  const empty = !profile.bio && Object.keys(profile.gamer_tags).length === 0 && profile.favorites.length === 0;

  return (
    <section className="space-y-3 rounded-xl border border-zinc-800 p-4">
      <div className="flex items-start gap-3">
        <CrownedAvatar crowned={titles.length > 0} userId={userId} name={name} updatedAt={profile.avatar_updated_at} size={56} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-lg font-semibold">{name}</h2>
            {editable && (
              <Link href="/profile" className="text-xs text-zinc-400 underline hover:text-white">
                프로필 편집
              </Link>
            )}
          </div>
          {titles.length > 0 && (
            <p className="flex flex-wrap gap-1">
              {titles.map((t, i) => (
                <TitleBadge key={i} title={t.title} group={t.group} />
              ))}
            </p>
          )}
          {profile.bio ? (
            <p className="text-sm text-zinc-300">{profile.bio}</p>
          ) : (
            editable && empty && <p className="text-sm text-zinc-500">프로필을 채우면 같은 그룹 친구들에게 보여요.</p>
          )}
          <GamerTags tags={profile.gamer_tags} />
        </div>
      </div>

      {profile.favorites.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-zinc-400">자주 하는 게임</p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {profile.favorites.map((f) => (
              <li key={f.title_norm} className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-900">
                <div className="flex aspect-[16/9] items-center justify-center bg-zinc-800">
                  {f.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="px-1 text-center text-[10px] text-zinc-500">{f.title}</span>
                  )}
                </div>
                <p className="truncate px-1.5 py-1 text-xs" title={f.title}>
                  {f.title}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
