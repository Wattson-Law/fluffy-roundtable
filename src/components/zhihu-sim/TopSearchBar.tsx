"use client";
import { PawPrint, UserRound, BookHeart, Search, History, LogIn, Library } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { editorialCatalog, publicExhibit } from "@/lib/public-exhibit";
import { loadReaderAccount, readerLoginHref, signedOut, type ReaderAccount, type ReaderLibraryItem } from "@/lib/reader-account";
import { ReaderLibraryDialog } from "./ReaderLibraryDialog";
import { SoundToggle, useFirstAudioGesture } from "@/components/companion/SoundToggle";
export function TopSearchBar({
  tab,
  onTab,
  onSearch,
  onHome,
  onProfile,
  onJournal,
  onHistory,
  journalCount,
  historyCount,
  onBringReading,
}: {
  tab: "hot" | "editors";
  onTab: (tab: "hot" | "editors") => void;
  onSearch: (q: string) => void;
  onHome: () => void;
  onProfile: () => void;
  onJournal: () => void;
  onHistory: () => void;
  journalCount: number;
  historyCount: number;
  /** Optional: bring one item from the reader's own Zhihu library to the table. */
  onBringReading?: (item: ReaderLibraryItem) => void;
}) {
  useFirstAudioGesture();
  const [q, setQ] = useState("");
  // Optional enhancement, never a gate. The public exhibit returns signed-out without any request.
  const [account, setAccount] = useState<ReaderAccount>(signedOut);
  const [shelf, setShelf] = useState(false);
  useEffect(() => {
    if (publicExhibit) return;
    const c = new AbortController();
    loadReaderAccount(false, c.signal).then((v) => {
      if (c.signal.aborted) return;
      setAccount(v);
      const url = new URL(window.location.href), back = url.searchParams.get("zhihu_auth");
      if (!back) return;
      url.searchParams.delete("zhihu_auth");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      if (back === "ok" && v.authenticated) setShelf(true);
    });
    return () => c.abort();
  }, []);
  const signOut = useCallback(() => setAccount((a) => ({ ...a, authenticated: false, user: undefined })), []);
  return (
    <header className="reading-mast">
      <div>
        <button className="mast-brand" onClick={onHome} aria-label="看山伴读首页">
          <PawPrint size={23} />
          <b>毛茸茸圆桌</b>
        </button>
        <form
          className="mast-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) onSearch(q.trim());
          }}
        >
          <Search size={15} />
          <input
            aria-label={editorialCatalog ? "搜索试读文章" : "搜索知乎问题"}
            placeholder="搜一个你想聊的问题"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button type="submit">搜索</button>
        </form>
        <div className="mast-tabs" aria-label="内容来源">
          {(
            [
              ["hot", "热榜"],
              ["editors", "编辑推荐"],
            ] as const
          ).map(([key, label]) => (
            <button key={key} aria-pressed={tab === key} onClick={() => onTab(key)}>
              {label}
            </button>
          ))}
        </div>
        <nav aria-label="我的书架">
          <button onClick={onHistory} aria-label={`阅读记录（${historyCount}篇）`}>
            <History size={16} />
            阅读记录<span>{historyCount}</span>
          </button>
          <button onClick={onJournal} aria-label={`猫咖手账（${journalCount}张）`}>
            <BookHeart size={16} />
            糯糯手账<span>{journalCount}</span>
          </button>
          <button onClick={onProfile} aria-label="我的伴读档案">
            <UserRound size={16} />
            伴读档案
          </button>
          {account.enabled && (account.authenticated ? (
            <button className="reader-account" onClick={() => setShelf(true)} aria-label={`我的知乎收藏（${account.user?.name ?? "知乎读者"}）`}>
              <Library size={16} />
              <em>{account.user?.name ?? "知乎读者"}</em>
            </button>
          ) : (
            <a className="reader-account" href={readerLoginHref} aria-label="知乎登录（可选）">
              <LogIn size={16} />
              <em>知乎登录</em>
            </a>
          ))}
          <SoundToggle />
        </nav>
      </div>
      {shelf && (
        <ReaderLibraryDialog
          account={account}
          onClose={() => setShelf(false)}
          onSignedOut={signOut}
          onBring={(item) => {
            setShelf(false);
            onBringReading?.(item);
          }}
        />
      )}
    </header>
  );
}
