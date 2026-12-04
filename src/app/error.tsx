"use client";
import { useEffect } from "react";

/** A warm stop instead of a white screen. Nothing about the error or the reader is sent anywhere. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="warm-stop" role="alert">
      <div>
        <p className="warm-stop-emoji" aria-hidden="true">🐱</p>
        <h1>糯糯不小心把书页碰乱了</h1>
        <p>别担心，你的书签和手账都还好好地存在这台设备上。刷新一下，糯糯就把小屋重新摆好。</p>
        <div className="warm-stop-actions">
          <button onClick={() => reset()}>再试一次</button>
          <button onClick={() => window.location.reload()}>刷新页面</button>
          <a href="/">回到阅读广场</a>
        </div>
      </div>
    </main>
  );
}
