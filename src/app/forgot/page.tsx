import Link from "next/link";
import { mailReady } from "@/lib/mail";
import ForgotForm from "./ForgotForm";

export default function ForgotPage() {
  return (
    <div className="mx-auto mt-16 max-w-sm space-y-6">
      <h1 className="text-center text-2xl font-bold">비밀번호 찾기</h1>
      {mailReady() ? (
        <ForgotForm />
      ) : (
        <p className="text-center text-sm text-zinc-400">아직 이메일로 비밀번호를 찾을 수 없어요. 사이트 관리자에게 문의해 주세요.</p>
      )}
      <p className="text-center text-sm">
        <Link href="/login" className="text-zinc-400 hover:text-white">
          ← 로그인으로 돌아가기
        </Link>
      </p>
    </div>
  );
}
