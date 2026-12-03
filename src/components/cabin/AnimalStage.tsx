"use client";
import { readingHref } from "@/lib/public-exhibit";
import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, MessageSquareText, Quote } from "lucide-react";
import { art } from "@/lib/art";
import { gaze, seats, listeners, handoffs, type WorryPet } from "@/lib/stage-reactions";
import type { TurnEmotion } from "@/lib/turn-intent";
import { names, type Turn } from "@/lib/companion";
import type { CuratedSource, QuoteRef, Speaker } from "@/types";

function Interjection({ text }: { text: string }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 1350);
    return () => clearTimeout(timer);
  }, []);
  return visible ? <span className="stage-interjection" aria-hidden="true">{text}</span> : null;
}

export function RoomScene({ alive, speaker, nudgedPet, rest, onAddress, compact, introDone,
  onIntroDone, onToggle, emotion, beat, beatId, worryTarget,
}: {
  alive: boolean; speaker?: Turn["speaker"]; nudgedPet: Speaker | null; rest: boolean;
  onAddress: (pet: Speaker) => void; compact: boolean; introDone: boolean;
  onIntroDone: () => void; onToggle: () => void; emotion: TurnEmotion;
  beat: number; beatId?: string; worryTarget?: WorryPet;
}) {
  const reduced = useReducedMotion();
  const film = useRef<HTMLVideoElement>(null);
  const play = alive && !rest && !reduced && !introDone;
  useEffect(() => {
    if (!play) film.current?.pause();
  }, [play]);
  useEffect(() => {
    if (!alive || introDone) return;
    if (rest || reduced) { onIntroDone(); return; }
    const timer = window.setTimeout(onIntroDone, 5200); // blocked or stalled media
    return () => clearTimeout(timer);
  }, [alive, rest, reduced, introDone, onIntroDone]);
  const active = worryTarget ?? (alive ? nudgedPet : null) ?? (speaker === "user" ? undefined : speaker);
  const label = active ? `${names[active]} · 接话` : speaker === "user" ? "伙伴在听你说" : "伙伴已入座";
  const bubbles = !alive || play || !active ? [] : worryTarget
    ? [{ pet: worryTarget, text: handoffs[worryTarget].reply }]
    : listeners(emotion, active, beat);
  function seat(pet: Speaker) {
    const look = gaze(pet, active), speaking = active === pet;
    const bubble = bubbles.find(b => b.pet === pet);
    return <button type="button" key={pet} className="bench-seat" data-speaker={pet}
      data-active={speaking} data-speaking={speaking} data-look={look} data-nudged={nudgedPet === pet}
      data-catching={worryTarget === pet} aria-label={`和${names[pet]}说句话`} title={`把话递给${names[pet]}`}
      onMouseDown={e => e.preventDefault()} onClick={() => onAddress(pet)}>
      {alive ? <span className="seat-body"><span className="gaze-frame"><img className="gaze-strip"
        src={art.gaze[pet]} alt="" draggable={false} style={{ transform: `translate3d(-${({left:0,center:1,right:2}[look])*100/3}%,0,0)` }} /></span></span>
        : <span className="seat-performance" aria-hidden="true">
          <img className="pose-rest" src={art.resting[pet]} alt="" /><img className="pose-talk" src={art.portrait[pet]} alt="" />
        </span>}
      {alive && <span className="seat-name">{names[pet]}{speaking && " · 正在说"}</span>}
      <MessageSquareText className="seat-voice" size={21} strokeWidth={1.8} aria-hidden="true" />
      {bubble && <Interjection key={`${beatId}:${active}:${nudgedPet}:${worryTarget}`} text={bubble.text} />}
    </button>;
  }
  return <div className={`room-scene at-table ${alive ? "alive-stage" : ""}`} data-compact={alive && compact}
    style={alive ? undefined : { backgroundImage: `url("${art.room}")` }} role="group" aria-label={`四位伙伴同桌。${label}`}>
    {alive ? <>
      <div className="stage-camera">
        <img className="stage-art" src={art.emptyStage} alt="" />
        <div className="table-ensemble">{seats.map(seat)}</div>
        <img className="stage-art stage-rim" src={art.tableFront} alt="" />
      </div>
      {!rest && !reduced && <video ref={film} className="stage-art arrival-film" data-playing={play} src={art.arrival} poster={art.arrivalPoster}
        muted playsInline autoPlay={play} preload={play ? "auto" : "none"} onEnded={play ? onIntroDone : undefined} onError={play ? onIntroDone : undefined} aria-hidden="true" />}
      {play ? <button className="stage-skip" onClick={onIntroDone}>跳过</button>
        : <button className="stage-skip stage-toggle" aria-expanded={!compact} onClick={onToggle}>{compact ? "展开小屋" : "收起舞台"}</button>}
    </> : <div className="table-ensemble">{seats.map(seat)}<img className="bench-table" src={art.roundTable} alt="" /></div>}
    {(play || !active) && <span className="scene-label" data-speaker={speaker ?? "gather"}><i />{play ? "伙伴陆续入座…" : label}</span>}
  </div>;
}
export function Evidence({ quote, onLocate }: { quote: QuoteRef; onLocate?: () => void }) {
  const label = (
    <>
      <small>
        <Quote size={12} /> {quote.reason || "原文摘录"} <ExternalLink size={12} />
      </small>
      <q>{quote.excerpt}</q>
      <span>
        {[quote.sourceAuthor && `@${quote.sourceAuthor}`, quote.sourceTitle]
          .filter(Boolean)
          .join(" · ")}{" "}
        ↗
      </span>
    </>
  );
  return onLocate ? (
    <button className="evidence-card" onClick={onLocate} title="回到这句原文">
      {label}
    </button>
  ) : (
    <a
      className="evidence-card"
      href={readingHref(quote.sourceUrl)}
      target="_blank"
      rel="noreferrer"
    >
      {label}
    </a>
  );
}
export function Sources({ sources, originalUrl }: { sources: CuratedSource[]; originalUrl?: string }) {
  if (!sources.length) return null;
  return (
    <div className="source-list">
      <small>{sources.every(s => s.url === originalUrl) ? "摇摇留下的原帖" : "摇摇找到的其他声音"} · {sources.length} 篇</small>
      {sources.map((s) => (
        <a href={readingHref(s.url)} key={s.url} target="_blank" rel="noreferrer">
          <strong>{s.title} ↗</strong>
          <span>
            @{s.author}{s.why && ` · ${s.why}`}
          </span>
        </a>
      ))}
    </div>
  );
}
