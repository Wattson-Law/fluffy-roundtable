"use client";
import { ArrowUpRight, Check } from "lucide-react";
import { HotFeedList } from "./HotFeedList";
import { hotQuestions, hotSnapshotLabel } from "@/lib/hot-feed-data";
import { sampleItems } from "@/lib/reading-samples";
import type { HotItem, ZhihuItem } from "@/types";

/** The feed never records an impression as a read or derives an interest from its filter. */
export function CommunityFeed({ tab, readUrls, onHot, onSample }: {
  tab: "hot" | "editors";
  readUrls: Set<string>;
  onHot: (item: HotItem) => void; onSample: (item: ZhihuItem) => void;
}) {
  return (
    <section className="community-feed" aria-label="阅读信息流">
      <header className="feed-heading">
        <b>{tab === "hot" ? `知乎热榜 · ${hotSnapshotLabel}` : "编辑推荐"}</b>
      </header>
      {tab === "hot" ? <HotFeedList items={hotQuestions} onOpen={onHot} /> : <>
        <div className="editorial-stream sample-shelf">
          {sampleItems.slice().reverse().map(item => <article className="community-story" key={item.id}>
            <div className="story-meta"><span className="byline-dot" aria-hidden="true">阅</span>{item.author}<i />{item.category}</div>
            <h2><button onClick={() => onSample(item)}>{item.title}</button></h2>
            <p>{item.contentText.split("\n")[0]}</p>
            <div className="story-footer"><span>{readUrls.has(item.url) ? <><Check size={13} />读过</> : "精选短读"}</span>
              <button aria-label={`阅读：${item.title}`} onClick={() => onSample(item)}>阅读全文 <ArrowUpRight size={13} /></button></div>
          </article>)}
        </div>
      </>}
    </section>
  );
}
