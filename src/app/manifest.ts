import type { MetadataRoute } from "next";

/** 휴대폰 홈 화면에 추가했을 때의 이름과 아이콘 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "같겜",
    short_name: "같겜",
    description: "친구랑 같이 할 게임, 이미 다 갖고 있을지도?",
    lang: "ko",
    start_url: "/",
    display: "minimal-ui",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
