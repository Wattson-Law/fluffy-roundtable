"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { art, stickerArt } from "@/lib/art";

const LAST_FRAME = 15;

function useWakeFrame(called: boolean) {
  const [frame, setFrame] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const target = called ? LAST_FRAME : 0;
    let raf = 0;
    function play() {
      cancelAnimationFrame(raf);
      const start = current.current;
      const since = performance.now();
      function tick(now: number) {
        const steps = motion.matches ? LAST_FRAME : Math.floor(Math.max(0, now - since) / (called ? 52 : 48));
        const next = start + Math.sign(target - start) * Math.min(steps, Math.abs(target - start));
        current.current = next;
        setFrame(next);
        if (next !== target) raf = requestAnimationFrame(tick);
      }
      tick(since);
    }
    play();
    motion.addEventListener("change", play);
    return () => { cancelAnimationFrame(raf); motion.removeEventListener("change", play); };
  }, [called]);
  return frame;
}

export function NuonuoDiaryDock({count, onOpen, invited, onDismiss, onNote}: {
  count: number; onOpen: () => void; invited: boolean; onDismiss: () => void; onNote: () => void;
}) {
  const [called, setCalled] = useState(false);
  const frame = useWakeFrame(called);
  const state = called && frame === LAST_FRAME ? "awake" : !called && frame === 0 ? "sleeping" : "waking";
  const hovering = useRef(false);
  const focused = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function syncAttention() {
    window.clearTimeout(timer.current);
    if (hovering.current || focused.current) setCalled(true);
    else timer.current = window.setTimeout(() => setCalled(false), 380);
  }
  return <aside className="diary-dock" aria-label="手账伙伴" data-sleep-state={state} data-frame={frame}
    onPointerEnter={e => { if (e.pointerType !== "touch") { hovering.current = true; syncAttention(); } }}
    onPointerLeave={() => { hovering.current = false; syncAttention(); }}
    onFocus={() => { focused.current = true; syncAttention(); }}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) { focused.current = false; syncAttention(); } }}>
    <button type="button" className="diary-pet" aria-label="打开糯糯手账" onClick={onOpen}>
      <span className="diary-cell" aria-hidden="true"><img src={art.nuonuoWakeSheet} alt="" draggable={false}
        style={{ transform: `translate3d(-${(frame % 4) * 25}%, -${Math.floor(frame / 4) * 25}%, 0)` }} /></span>
      <span className="sleep-letters" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>
      <span className="diary-caption"><i aria-hidden="true"/>糯糯手账 · {count}</span>
    </button>
    {!invited && <button type="button" className="diary-guidance" data-open={called} inert={!called} onClick={onOpen}>
      <strong>糯糯 · 阅读手账</strong>
      <span>{count ? `醒啦！已收好 ${count} 句摘录，随时存成 4:5 手账卡。` : "刚被你叫醒啦～边读边摘金句，存成今日手账卡。"}</span>
      <b>翻开手账 →</b>
    </button>}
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
  </aside>;
}
