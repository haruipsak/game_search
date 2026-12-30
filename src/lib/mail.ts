import "server-only";
import nodemailer from "nodemailer";

/** 메일 발송 설정(.env 의 SMTP_*)이 되어 있는지. 없으면 이메일 등록과 비밀번호 찾기를 숨긴다 */
export function mailReady(): boolean {
  return !!process.env.SMTP_USER && !!process.env.SMTP_PASS;
}

export async function sendMail(to: string, subject: string, text: string) {
  const port = Number(process.env.SMTP_PORT) || 465;
  const user = process.env.SMTP_USER!;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    // 465 는 처음부터 TLS, 그 외(587 등)는 STARTTLS 를 강제해서 비밀번호가 평문으로 나가지 않게 한다
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass: process.env.SMTP_PASS! },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: { name: "같겜", address: process.env.MAIL_FROM || user }, to, subject, text });
}
