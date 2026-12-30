import { notFound } from "next/navigation";
import LibraryView from "@/components/LibraryView";
import { pageUser } from "@/lib/page";
import { getLibrary, getMember } from "@/lib/queries";

export default async function FriendLibrary({ params }: { params: Promise<{ id: string }> }) {
  const user = await pageUser();
  // 같은 그룹이 아니면 존재하지 않는 사람처럼 404
  const member = getMember(Number((await params).id), user.id);
  if (!member || (!member.is_public && member.id !== user.id)) notFound();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{member.display_name}의 라이브러리</h1>
      <LibraryView games={getLibrary(member.id)} emptyText="아직 연결된 게임이 없어요." />
    </div>
  );
}
