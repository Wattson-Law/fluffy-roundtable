"use client";
import { PawPrint, UserRound, BookHeart, Search, History } from "lucide-react";
import { useState } from "react";
import { editorialCatalog } from "@/lib/public-exhibit";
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
}) {
  useFirstAudioGesture();
  const [q, setQ] = useState("");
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
            placeholder={editorialCatalog ? "搜索编辑室文章" : "搜一篇想读的问题"}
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
          <SoundToggle />
        </nav>
      </div>
    </header>
  );
}
