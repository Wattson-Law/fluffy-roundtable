"use client";
import { useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { stickerArt } from "@/lib/art";
import { DockGuide } from "./DockGuide";

export function NuonuoDiaryDock({count, onOpen, invited, onDismiss, onNote}: {
  count: number; onOpen: () => void; invited: boolean; onDismiss: () => void; onNote: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  return <aside className="diary-dock" aria-label="手账伙伴">
    <button className="diary-pet" aria-label="打开糯糯手账" onClick={onOpen}>
      <img src={stickerArt("nuonuo_listen")} alt="" />
      <span className="pet-caption">糯糯手账 <b>{count}</b></span>
    </button>
      {invited && (
        <section className="cat-note" aria-label="糯糯的便签" aria-live="polite">
          <div className="note-label">
            <img src={stickerArt("nuonuo_offer")} alt="糯糯踱过来送便签" />
            糯糯留了一张便签
            <button aria-label="收起便签" onClick={onDismiss}>
              <X size={15} />
            </button>
          </div>
          <p>有空聊两句吗？</p>
          <div>
            <button onClick={onNote}>
              回糯糯一句 <ArrowUpRight size={13} />
            </button>
            <button onClick={onDismiss}>先不聊</button>
          </div>
        </section>
      )}
    {!invited && !hidden && <DockGuide title="糯糯 · 阅读手账" action="翻开手账 →" onOpen={onOpen} onClose={() => setHidden(true)}>
      {count ? `已收好 ${count} 句，可存 4:5 手账卡。` : "边读边摘金句，生成今日手账卡。"}
    </DockGuide>}
  </aside>;
}
