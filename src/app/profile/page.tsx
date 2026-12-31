import { pageUser } from "@/lib/page";
import { getDb, plain } from "@/lib/db";
import { getProfile } from "@/lib/profile";
import ProfileForm from "./ProfileForm";

export default async function ProfilePage() {
  const user = await pageUser();
  // '자주 하는 게임' 고르기용: 여러 플랫폼에 있는 같은 게임은 하나로
  const games = getDb()
    .prepare("SELECT title_norm, MIN(title) AS title FROM games WHERE user_id = ? GROUP BY title_norm ORDER BY title COLLATE NOCASE")
    .all(user.id).map(plain) as { title_norm: string; title: string }[];
  const profile = getProfile(user.id);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">프로필</h1>
        <p className="text-sm text-zinc-400">같은 그룹 친구들에게 보여요. 친구 추가 정보는 라이브러리를 비공개로 해도 공유돼요.</p>
      </div>
      <ProfileForm
        userId={user.id}
        name={user.display_name}
        avatarUpdatedAt={profile.avatar_updated_at}
        bio={profile.bio}
        tags={profile.gamer_tags}
        favorites={profile.favorites.map(({ title_norm, title }) => ({ title_norm, title }))}
        games={games}
      />
    </div>
  );
}
