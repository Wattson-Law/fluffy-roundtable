import Link from "next/link";

export default function NotFound() {
  return (
    <main className="warm-stop">
      <div>
        <p className="warm-stop-emoji" aria-hidden="true">🐾</p>
        <h1>这一页被糯糯叼走了</h1>
        <p>链接可能已经换了地方。回到阅读广场，四位伙伴还在窗边等你。</p>
        <div className="warm-stop-actions">
          <Link href="/">回到阅读广场</Link>
        </div>
      </div>
    </main>
  );
}
