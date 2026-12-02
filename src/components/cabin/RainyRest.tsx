"use client";
import { useEffect, useRef } from "react";
import { art } from "@/lib/art";
import { playPetSound, startRain } from "@/lib/pet-sound";
import { SoundToggle, useMuted } from "@/components/companion/SoundToggle";
export function RainyRest({ onBack }: { onBack: () => void }) {
  const muted = useMuted(),
    back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
  }, []);
  useEffect(() => {
    if (muted) return;
    let stop = () => {},
      timer = 0;
    const refresh = () => {
      stop();
      clearInterval(timer);
      if (document.visibilityState !== "visible") return;
      stop = startRain();
      playPetSound("purr");
      timer = window.setInterval(() => playPetSound("purr"), 14000);
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stop();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [muted]);
  return (
    <section
      className="rainy-rest"
      aria-label="雨夜的小屋"
    >
      <img className="stage-art" src={art.rainy} alt="" />
      <div className="rain-window" aria-hidden="true" />
      <div className="fire-glow" aria-hidden="true" />
      <div className="rest-controls">
        <button ref={back} onClick={onBack}>
          ← 返回圆桌
        </button>
        <span>坐一会儿 · 细雨与呼噜声</span>
        <SoundToggle />
      </div>
    </section>
  );
}
