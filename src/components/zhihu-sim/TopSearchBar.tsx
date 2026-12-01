"use client";
import { UserRound, BookHeart, Search, History } from "lucide-react";
import { useState } from "react";
import { editorialCatalog } from "@/lib/public-exhibit";
export function TopSearchBar({
  onSearch,
  onHome,
  onProfile,
  onJournal,
  onHistory,
  journalCount,
  historyCount,
}: {
  onSearch: (q: string) => void;
  onHome: () => void;
  onProfile: () => void;
  onJournal: () => void;
  onHistory: () => void;
  journalCount: number;
  historyCount: number;
}) {
  const [q, setQ] = useState("");
  return (
    <header className="reading-mast">
      <div>
        <button className="mast-brand" onClick={onHome} aria-label="看山伴读首页">
          <b>知乎</b><small>模拟站</small>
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
        <nav aria-label="我的书架">
          <button onClick={onHistory} aria-label={`阅读记录（${historyCount}篇）`}>
            <History size={16} />
            阅读记录<span>{historyCount}</span>
          </button>
          <button onClick={onJournal} aria-label={`猫咖手账（${journalCount}张）`}>
            <BookHeart size={16} />
            猫咖手账
          </button>
          <button onClick={onProfile} aria-label="我的伴读档案"><UserRound size={16} />伴读档案</button>
        </nav>
      </div>
    </header>
  );
}
