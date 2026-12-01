"use client";
import { readingHref } from "@/lib/public-exhibit";
import { DiaryWorkspace } from "./DiaryWorkspace";
import { BookHeart } from "lucide-react";
import { BookmarkTicket } from "@/components/companion/PassageBookmark";
import type { ReadingTrailItem, JournalEntry, PassageBookmark } from "@/types";
import { names } from "@/lib/companion";
import { art } from "@/lib/art";
import { PaperDialog } from "@/components/companion/PaperDialog";
import { dateLabel } from "@/components/companion/ReadingNotebook";
const badgeCats: Record<JournalEntry["catBadgeTheme"], string> = {
  compass_orange: art.resting.purr_cat,
  cocoa_ragdoll: art.sleeping,
  goggles_calico: art.portrait.purr_cat,
  cyber_gpu: art.portrait.purr_cat,
};

export function CatJournalDrawer({
  onClose,
  history,
  entries,
  onLocate,
}: {
  onClose: () => void;
  history: ReadingTrailItem[];
  entries: JournalEntry[];
  onLocate: (m: PassageBookmark) => void;
}) {
  return (
    <PaperDialog label="猫咖手账" className="shelf-dialog diary-dialog" onClose={onClose}>
      <DiaryWorkspace entries={entries} history={history} onClose={onClose} onLocate={onLocate}>
        <details className="saved-cards" open={entries.length > 0}>
          <summary>已收好的掌控卡 · {entries.length}</summary>
          <p className="muted">
            {entries.length
              ? `已收录 ${entries.length} 张 · 每张都是你亲自拍板留下的小凭证。`
              : "只收下你亲自拍板的卡片。一起翻过的原帖和那天的暖话，都会悄悄夹在里面。"}
          </p>
          {!entries.length ? (
            <div className="shelf-empty">
              <img src={art.sleeping} alt="睡着的糯糯" />
              <p>第一张卡片的位置，一直给你暖着。</p>
            </div>
          ) : (
            entries.map((e) => (
              <article key={e.id} className="decision-paper journal-entry">
                <img
                  className="journal-cat"
                  src={badgeCats[e.catBadgeTheme]}
                  alt=""
                  aria-hidden="true"
                />
                <small>
                  <BookHeart size={13} />
                  {dateLabel(e.createdAt)} · {e.catBadgeName}
                </small>
                <h3>{e.topicTitle}</h3>
                <p>{e.oneLineTakeaway}</p>
                <div className="micro">
                  <b>记下的小行动</b>
                  <p>{e.microAction}</p>
                </div>
                {e.keepsake && (
                  <blockquote className="journal-keepsake" data-speaker={e.keepsake.speaker}>
                    <span>那天{names[e.keepsake.speaker]}说</span>
                    <p>「{e.keepsake.text}」</p>
                  </blockquote>
                )}
                {e.bookmark && (
                  <BookmarkTicket mark={e.bookmark} onLocate={() => onLocate(e.bookmark!)} />
                )}
                <div className="source-list">
                  {e.sources.map((s, i) => (
                    <a key={i} href={readingHref(s.url)} target="_blank" rel="noreferrer">
                      {s.title} ↗
                    </a>
                  ))}
                </div>
              </article>
            ))
          )}
        </details>
      </DiaryWorkspace>
    </PaperDialog>
  );
}
