"use client";
import { readingHref } from "@/lib/public-exhibit";
import { useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { ExternalLink, MessageSquareText, Quote } from "lucide-react";
import { art } from "@/lib/art";
import { names, type Turn } from "@/lib/companion";
import type { CuratedSource, QuoteRef, Speaker } from "@/types";

// Seats never change keys: a handoff changes the pose in place, not the cast of the room.
const seats: Speaker[] = ["owl", "purr_cat", "kanshan", "shiba"];

export function RoomScene({
  alive,
  speaker,
  nudgedPet,
  rest,
  onAddress,
}: {
  alive: boolean;
  nudgedPet: Speaker | null;
  speaker?: Turn["speaker"];
  rest: boolean;
  onAddress: (pet: Speaker) => void;
}) {
  const reduced = useReducedMotion();
  const [finished, setFinished] = useState(false);
  const play = alive && !rest && !reduced && !finished;
  useEffect(() => {
    if (rest) setFinished(true);
    if (!play) return;
    const timer = window.setTimeout(() => setFinished(true), 4500);
    return () => clearTimeout(timer);
  }, [play, rest]);
  const label = !speaker
    ? "伙伴入座"
    : speaker === "user"
      ? "伙伴在听你说"
      : `${names[speaker]} · 接话`;
  return (
    <div
      className={`room-scene at-table ${alive ? "alive-stage" : ""}`}
      style={alive ? undefined : {backgroundImage: `url("${art.room}")`}}
      role="group"
      aria-label={!speaker ? "看山在桌边，伙伴们来到小屋" : `四位伙伴同桌。${label}`}
    >
      {alive && <img className="stage-art" src={art.afternoon} alt="" />}
      {alive && !reduced && !rest && <video className="stage-art arrival-film" data-playing={play}
        src={art.arrival} poster={art.arrivalPoster} muted playsInline autoPlay preload="auto"
        onEnded={() => setFinished(true)} onError={() => setFinished(true)} aria-hidden="true" />}
      {(play || !speaker || speaker === "user") && (
        <span className="scene-label" data-speaker={speaker ?? "gather"}>
          <i />{play ? "伙伴陆续入座…" : !speaker ? "伙伴已入座" : label}
        </span>
      )}
      {play && <button className="stage-skip" onClick={() => setFinished(true)}>跳过</button>}
      <div className="table-ensemble">
        {seats.map((pet) => (
          <button
            type="button"
            key={pet}
            className="bench-seat"
            data-speaker={pet}
            data-active={speaker === pet}
            data-nudged={nudgedPet === pet}
            aria-label={`和${names[pet]}说句话`}
            title={`把话递给${names[pet]}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onAddress(pet)}
          >
            <span className="seat-performance" aria-hidden="true">
              <img className="pose-rest" src={art.resting[pet]} alt="" draggable={false} />
              <img className="pose-talk" src={art.portrait[pet]} alt="" draggable={false} />
            </span>
            {alive && (
              <span className="seat-name">
                {names[pet]}
                {speaker === pet && " · 正在说"}
              </span>
            )}
            <MessageSquareText
              className="seat-voice"
              size={21}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </button>
        ))}
        <img className="bench-table" src={art.roundTable} alt="" draggable={false} />
      </div>
    </div>
  );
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
export function Sources({ sources }: { sources: CuratedSource[] }) {
  if (!sources.length) return null;
  return (
    <div className="source-list">
      <small>摇摇找到的其他声音 · {sources.length} 篇</small>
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
