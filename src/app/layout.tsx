import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./reading-room.css";
import "./community-feed.css";
import "./companions.css";

export const metadata: Metadata = {
  title: "模拟知乎 · 看山伴读与毛茸茸圆桌",
  description:
    "读一篇文章，从右下角打开刘看山。与四位伙伴共读、聊天，在本浏览器回看书签与亲口说过的近况。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f7fa",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
