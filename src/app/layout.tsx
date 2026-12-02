import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./reading-room.css";
import "./community-feed.css";
import "./companions.css";

export const metadata: Metadata = {
  title: "毛茸茸圆桌 · 窗边阅读与伙伴陪伴",
  description:
    "逛热榜，读不同人的回答。把在意的一句带到窗边，和看山、糯糯、圆咕、摇摇聊聊。",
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
