import { readingHref } from "@/lib/public-exhibit";
import { useEffect, useState, type ReactNode } from "react";
import { UserRound } from "lucide-react";
import type { Speaker } from "@/types";
import { beatDelayMs, splitReplyBeats, type VibeMode } from "@/lib/pet-rhythm";
import { emotionStickerFor, getSticker } from "@/lib/sticker-pack";
import { handoffs, type WorryPet } from "@/lib/stage-reactions";
import { detectEmotion, isNegativeEmotion } from "@/lib/turn-intent";
import { playPetSound } from "@/lib/pet-sound";
import { art, stickerArt } from "@/lib/art";
import { names, type Turn } from "@/lib/companion";
import { zhihuSource } from "@/lib/listening-topics";

// 贴纸底部音效文案按 mood 贴合情绪，不再把所有摇摇贴纸写死成「汪呜 · 啪嗒」。
const stickerCaption: Record<string, string> = {
  fierce: "💢 汪！护短拍桌",
  comfort: "💧 轻拍手背 · 贴贴",
  smirk: "✨ 推眼镜 · 看穿",
  note: "📝 沙沙 · 记本上",
  wave: "♪ 抬爪打招呼",
  listen: "♪ 竖起耳朵 · 轻响",
  curious: "♪ 歪头好奇",
  cheer: "♪ 开心转圈 · 啪嗒",
  offer: "♪ 递过来 · 啪嗒",
  sleepy: "♪ 打盹 · 呼噜",
};

export function RoundThread({
  turns,
  vibe,
  alive,
  attachment,
  onHandOff,
  onReplay,
  onAddress,
  onOpenPick,
}: {
  turns: Turn[];
  vibe: VibeMode;
  alive: boolean;
  onOpenPick?: (pickId: string) => void;
  onAddress: (pet: Speaker) => void;
  onReplay: (pet: Speaker) => void;
  onHandOff?: (id: string, pet: WorryPet, from: HTMLElement) => void;
  attachment: (turn: Turn) => ReactNode;
}) {
  // Restored messages belong on the page, but are neither arrivals nor new announcements.
  const [restored] = useState(() => new Set(turns.map((t) => t.id)));
  const [choosing, setChoosing] = useState<string | null>(null);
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
        // 情绪强绑定：显式贴纸优先；负面轮按 emotion×speaker 补一张贴合的；缺省宁可不显示，
        // 彻底删掉 vibe==="cozy"?"listen":"cheer" 的盲兜底，绝不给负面情绪配 cheer 笑脸。
        const sticker = alive
          ? t.sticker
            ? getSticker(t.sticker)
            : t.kind === "reply" && who !== "user" && t.emotion && isNegativeEmotion(t.emotion)
              ? emotionStickerFor(who, t.emotion)
              : undefined
          : undefined;
        const beats = !alive || who === "user" || t.kind === "script" ? [t.text] : splitReplyBeats(t.text);
        const url = t.kind === "listening" ? zhihuSource(t.publicUrl) : undefined;
        return (
          <div
            className="round-message"
            key={t.id}
            data-speaker={who}
            data-disposed={!!t.disposedTo}
            data-kind={t.kind}
            data-via={t.via}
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
              {who === "user" && onHandOff && isNegativeEmotion(t.emotion ?? detectEmotion(t.text)) && (
                <div className="worry-actions">
                  {t.disposedTo ? <small className="worry-stamp" role="status">{handoffs[t.disposedTo].stamp}</small> : <>
                    <button type="button" aria-expanded={choosing === t.id} onClick={() => setChoosing(choosing === t.id ? null : t.id)}>把这事交出去</button>
                    {choosing === t.id && (Object.keys(handoffs) as WorryPet[]).map(pet => <button type="button" key={pet}
                      onClick={e => { onHandOff(t.id, pet, e.currentTarget); setChoosing(null); }}>{handoffs[pet].choice}</button>)}
                  </>}
                </div>
              )}
              {sticker && (
                <div className="sticker-message">
                  <img src={stickerArt(sticker.id)} alt={sticker.label} />
                  <button
                    type="button"
                    onClick={() => {
                      if (who !== "user") onReplay(who);
                      playPetSound(sticker.sound);
                      playPetSound("sticker_plop");
                    }}
                  >
                    {stickerCaption[sticker.mood] ?? `♪ ${sticker.label}`}
                  </button>
                </div>
              )}
              {who !== "user" && !!t.recommendations?.length && (
                <div className="pick-rec-stack pick-rec-list">
                  {t.recommendations.map((pick) => (
                    <button key={pick.id} type="button" className="pick-rec-card" data-pick-id={pick.id}
                      disabled={!onOpenPick} onClick={() => onOpenPick?.(pick.id)}>
                      <span className="pick-rec-badge">知乎相关帖子</span>
                      <strong className="pick-rec-title">{pick.title}</strong>
                      <span className="pick-rec-meta">
                        <span>{pick.answerCount} 回答{pick.totalVotes ? ` · ${pick.totalVotes} 赞` : ""}</span>
                        <span className="pick-rec-cta">去读 →</span>
                      </span>
                    </button>
                  ))}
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
