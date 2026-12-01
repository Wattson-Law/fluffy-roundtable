import { readingHref } from "@/lib/public-exhibit";
import { useEffect, useState, type ReactNode } from "react";
import { UserRound } from "lucide-react";
import type { Speaker } from "@/types";
import { beatDelayMs, splitReplyBeats, type VibeMode } from "@/lib/pet-rhythm";
import { STICKERS, pickFallbackSticker } from "@/lib/sticker-pack";
import { playPetSound } from "@/lib/pet-sound";
import { art, stickerArt } from "@/lib/art";
import { names, type Turn } from "@/lib/companion";
import { zhihuSource } from "@/lib/listening-topics";

export function RoundThread({
  turns,
  labelLocal,
  vibe,
  alive,
  attachment,
  onAddress,
}: {
  turns: Turn[];
  vibe: VibeMode;
  alive: boolean;
  labelLocal: boolean;
  onAddress: (pet: Speaker) => void;
  attachment: (turn: Turn) => ReactNode;
}) {
  // Restored messages belong on the page, but are neither arrivals nor new announcements.
  const [restored] = useState(() => new Set(turns.map((t) => t.id)));
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <div
      className="round-thread"
      role="log"
      aria-label="聊天记录"
      aria-live={ready ? "polite" : "off"}
      aria-relevant="additions"
      aria-atomic="false"
    >
      {turns.map((t) => {
        const who = t.speaker;
        const sticker =
          alive &&
          (t.sticker
            ? STICKERS.find((s) => s.id === t.sticker)
            : t.kind === "reply" && who !== "user"
              ? pickFallbackSticker(who, vibe === "cozy" ? "listen" : "cheer")
              : undefined);
        const voice =
          sticker &&
          (
            {
              nuonuo: ["喵呜", "meow"],
              yaoyao: ["汪呜", "bark"],
              yuangu: ["咕咕", "coo"],
              kanshan: ["轻茶", "tea"],
            } as const
          )[sticker.speaker];
        const beats = !alive || who === "user" ? [t.text] : splitReplyBeats(t.text);
        const source =
          t.via === "model"
            ? "模型回复"
            : t.via === "fallback"
              ? "本机兜底"
              : t.via === "local" && labelLocal
                ? "本机回复"
                : null;
        const url = t.kind === "listening" ? zhihuSource(t.publicUrl) : undefined;
        return (
          <div
            className="round-message"
            key={t.id}
            data-speaker={who}
            data-kind={t.kind}
            data-new={!restored.has(t.id)}
          >
            {who === "user" ? (
              <span className="message-face" aria-hidden="true">
                <UserRound size={18} />
              </span>
            ) : (
              <button
                className="message-face pet-face"
                type="button"
                aria-label={`和${names[who]}说句话`}
                title={`把话递给${names[who]}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onAddress(who)}
              >
                <img src={art.resting[who]} alt="" draggable={false} />
              </button>
            )}
            <div className="message-column">
              <div className="message-byline">
                <strong>{who === "user" ? "你" : names[who]}</strong>
                {t.kind === "note" && <small>主动便签</small>}
                {who !== "user" && source && <small className="voice-source">{source}</small>}
              </div>
              {(!sticker || who !== "user") && (
                <div className="message-bubble beat-group">
                  {beats.map((beat, i) => (
                    <span
                      key={i}
                      className="reply-beat"
                      style={{ animationDelay: `${beatDelayMs(i, vibe)}ms` }}
                    >
                      {beat}
                    </span>
                  ))}
                </div>
              )}
              {sticker && voice && (
                <div className="sticker-message">
                  <img src={stickerArt(sticker.id)} alt={sticker.label} />
                  <button
                    type="button"
                    onClick={() => {
                      playPetSound(voice[1]);
                      playPetSound("sticker_plop");
                    }}
                  >
                    ♪ {voice[0]} · 啪嗒
                  </button>
                </div>
              )}
              {url && (
                <a
                  className="paper-link message-link"
                  href={readingHref(url)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  回看这条知乎原帖 ↗
                </a>
              )}
              {attachment(t)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
