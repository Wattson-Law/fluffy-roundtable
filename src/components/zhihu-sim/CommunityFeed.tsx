"use client";
import { ArrowUpRight, BookOpen, Check, Radio } from "lucide-react";
import { HotFeedList } from "./HotFeedList";
import { editorialCatalog, publicExhibit } from "@/lib/public-exhibit";
import { sampleItems } from "@/lib/reading-samples";
import type { HotItem, ZhihuItem } from "@/types";

/** The feed never records an impression as a read or derives an interest from its filter. */
export function CommunityFeed({ tab, onTab, hot, loading, live, quotaNote, readUrls, onHot, onSample }: {
  tab: "hot" | "editors"; onTab: (tab: "hot" | "editors") => void;
  hot: HotItem[]; loading: boolean; live: boolean; quotaNote: string; readUrls: Set<string>;
  onHot: (item: HotItem) => void; onSample: (item: ZhihuItem) => void;
}) {
  const showHot = tab === "hot" && !editorialCatalog && (loading || live);
  return (
    <section className="community-feed" aria-label="阅读信息流">
      <header className="feed-heading">
        <div className="stream-tabs" aria-label="内容来源">
          <button aria-pressed={tab === "editors"} onClick={() => onTab("editors")}><BookOpen size={15} />编辑推荐</button>
          <button aria-pressed={tab === "hot"} onClick={() => onTab("hot")}><Radio size={15} />知乎热榜</button>
        </div>
        <small title={quotaNote || undefined}><i className={live && tab === "hot" ? "live" : ""} />
          {publicExhibit ? "本机接话" : editorialCatalog || tab === "editors" ? "编辑室原创" : loading ? "正在取书" : live ? "实时书单" : "暂未连上书单"}
        </small>
      </header>
      {showHot ? <HotFeedList items={hot} loading={loading} onOpen={onHot} /> : <>
        <p className="feed-source">{tab === "hot"
          ? editorialCatalog ? "这一版不连接实时热榜。下面是编辑室原创，不按热度排名。" : "这次没有取到实时榜单。先翻翻编辑室的文章，不算作今日热榜。"
          : "看山编辑室的原创文章，不是知乎用户的回答。"}</p>
        <div className="editorial-stream sample-shelf">
          {sampleItems.slice().reverse().map(item => <article className="community-story" key={item.id}>
            <div className="story-meta"><span className="byline-dot" aria-hidden="true">阅</span>{item.author}<i />{item.category}</div>
            <h2><button onClick={() => onSample(item)}>{item.title}</button></h2>
            <p>{item.contentText.split("\n")[0]}</p>
            <div className="story-footer"><span>{readUrls.has(item.url) ? <><Check size={13} />读过</> : "原创 · 短读"}</span>
              <button aria-label={`阅读：${item.title}`} onClick={() => onSample(item)}>阅读全文 <ArrowUpRight size={13} /></button></div>
          </article>)}
        </div>
      </>}
    </section>
  );
}
