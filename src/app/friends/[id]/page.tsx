import { notFound } from "next/navigation";
import LibraryView from "@/components/LibraryView";
import PlayRecords from "@/components/PlayRecords";
import ProfileCard from "@/components/ProfileCard";
import { pageUser } from "@/lib/page";
import { getPlayRecords } from "@/lib/discordPlay";
import { getLibrary, getMember } from "@/lib/queries";
import { getProfile } from "@/lib/profile";
import { getEarnedTitles } from "@/lib/ranking";

export default async function FriendLibrary({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser();
  // 같은 그룹이 아니면 존재하지 않는 사람처럼 404
  const member = getMember(Number((await params).id), user.id);
  if (!member) notFound();
  const me = member.id === user.id;
  const libraryVisible = !!member.is_public || me;

  // 프로필(사진·소개·친구 추가 정보)은 같은 그룹이면 항상 보인다. 라이브러리를 비공개로 했다면 자주 하는 게임도 숨긴다
  const profile = getProfile(member.id, true);
  if (!libraryVisible) profile.favorites = [];

  return (
    <div className="space-y-4">
      <ProfileCard
        userId={member.id}
        name={member.display_name}
        profile={profile}
        editable={me}
        titles={getEarnedTitles(member.id, user.id)}
      />
      <h1 className="text-2xl font-bold">{member.display_name}의 서재</h1>
      {libraryVisible && <PlayRecords records={getPlayRecords(member.id, false)} />}
      {libraryVisible ? (
        <LibraryView games={getLibrary(member.id, true)} emptyText="아직 연결된 게임이 없어요." />
      ) : (
        <p className="py-10 text-center text-zinc-400">라이브러리를 비공개로 해 두었어요.</p>
      )}
    </div>
  );
}
