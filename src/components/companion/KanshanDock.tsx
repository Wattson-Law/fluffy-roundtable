"use client";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { DockGuide } from "./DockGuide";
import { art } from "@/lib/art";

export function KanshanDock({
  count,
  afterglow,
  onOpen,
}: {
  count: number;
  afterglow?: boolean;
  onOpen: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  const reduced = useReducedMotion();
  const [wakeFrame, setWakeFrame] = useState<number | null>(null);
  const wakeTimer = useRef<number | null>(null);
  useEffect(() => {
    if (!reduced)
      art.wake.forEach((src) => {
        new Image().src = src;
      });
  }, [reduced]);
  useEffect(
    () => () => {
      if (wakeTimer.current !== null) clearTimeout(wakeTimer.current);
    },
    [],
  );
  function wake() {
    if (wakeTimer.current !== null) return;
    if (reduced) {
      onOpen();
      return;
    }
    function step(i: number) {
      if (i === art.wake.length) {
        wakeTimer.current = null;
        setWakeFrame(null);
        onOpen();
      } else {
        setWakeFrame(i);
        wakeTimer.current = window.setTimeout(() => step(i + 1), 28);
      }
    }
    step(0);
  }
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (reduced) return;
    let i = 0;
    const seq = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0];
    let id: ReturnType<typeof setTimeout>;
    function tick() {
      if (document.visibilityState !== "visible") return;
      setFrame(seq[i]);
      i = (i + 1) % seq.length;
      id = setTimeout(tick, i === 0 ? 3600 : 125);
    }
    function restart() {
      clearTimeout(id);
      if (document.visibilityState === "visible") tick();
    }
    restart();
    document.addEventListener("visibilitychange", restart);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [reduced]);
  return (
    <aside className="window-dock" aria-label="窗边伙伴">
      {!hidden && <DockGuide title="看山 · 圆桌小屋" action="进小屋聊 →" onOpen={wake} onClose={() => setHidden(true)}>
        {afterglow ? "刚才那句话，还能接着聊。" : count ? `陪你读了 ${count} 篇，聊聊哪句？` : "点我喊伙伴入座，聊聊这句。"}
      </DockGuide>}
      <button
        className="window-pet"
        data-waking={wakeFrame !== null}
        onClick={wake}
        aria-label="打开毛茸茸小屋"
      >
        <img
          className="pet-ink"
          src={wakeFrame === null ? art.ink[reduced ? 0 : frame] : art.wake[wakeFrame]}
          alt="刘看山伏在窗沿，用黑爪扶着书写字"
        />
        <img className="pet-rail" src={art.rail} alt="" />
        <span className="pet-caption">
          <i /> 看山小屋{count > 0 && <b>{count}</b>}
        </span>
      </button>
    </aside>
  );
}
