"use client";
import { readingHref } from "@/lib/public-exhibit";
import { type CSSProperties, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowRight, Bookmark, BookOpen, MessageSquare, X } from "lucide-react";
import { BookmarkTicket } from "@/components/companion/PassageBookmark";
import type { PassageBookmark, QuoteRef, Speaker } from "@/types";
import { art } from "@/lib/art";
import { useOpeningPlayback } from "./useOpeningPlayback";
import { names, type Room, type Turn } from "@/lib/companion";
import { PaperDialog } from "@/components/companion/PaperDialog";
import { resolveVibe } from "@/lib/pet-rhythm";
import { playPetSound } from "@/lib/pet-sound";
import { detectEmotion } from "@/lib/turn-intent";
import type { WorryPet } from "@/lib/stage-reactions";
import { SoundToggle } from "@/components/companion/SoundToggle";
import type { Sticker } from "@/lib/sticker-pack";
import { StickerPicker } from "./StickerPicker";
import { RainyRest } from "./RainyRest";
import { RoomScene, Evidence, Sources } from "./AnimalStage";
import { RoundThread } from "./RoundThread";
import { useThreadScroll } from "./useThreadScroll";
import { ControlCard } from "./ControlCard";

type ArticleControls = {
  loading: boolean;
  error: string | null;
  onPersonal: () => void;
  onRetry: () => void;
  onAdvance: (key: string, cursor: number) => void;
  onChoose: (c: { id: string; label: string }) => void;
  onCommit: () => void;
  onLocate: (m: PassageBookmark) => void;
  choosing: boolean;
};

/** A short, judge-readable name for the live model id, e.g. deepseek-chat → DeepSeek. */
export function modelLabel(id: string): string {
  const m = id.toLowerCase();
  if (m.includes("deepseek")) return "DeepSeek";
  if (m.includes("qwen") || m.includes("tongyi")) return "通义千问";
  if (m.includes("glm")) return "GLM";
  if (m.includes("kimi") || m.includes("moonshot")) return "Kimi";
  return "真模型";
}

export function CabinModal({
  room,
  draft,
  setDraft,
  onClose,
  onOpenPick,
  onFoldStart,
  onDraftStart,
  onSay,
  onSticker,
  onDispose,
  onSaveDiary,
  onRestChange,
  article,
  chat,
  cabinExtras,
  publicDesk,
  onOpenJournal,
  publicTopic,
  memorySlip,
  quoteDraft,
}: {
  room?: Room;
  draft: string;
  setDraft: (s: string) => void;
  onClose: () => void;
  onOpenPick?: (pickId: string) => void;
  onFoldStart?: () => void;
  onDraftStart?: () => void;
  onRestChange?: (rest: boolean) => void;
  onDispose?: (id: string, target: WorryPet) => void;
  onSticker?: (s: Sticker) => void;
  onSaveDiary?: () => void;
  onSay: (s: string) => void;
  article?: ArticleControls;
  cabinExtras?: ReactNode;
  publicDesk?: ReactNode;
  onOpenJournal?: () => void;
  publicTopic?: string;
  memorySlip?: ReactNode;
  quoteDraft?: { online: boolean; onRemove: () => void };
  chat?: {
    model: string | null;
    busy: boolean;
    checking: boolean;
    notice: string;
    floor: "none" | "offer" | "reader";
    onPass: () => void;
  };
}) {
  const { loading, error } = article ?? {};
  const reduced = useReducedMotion();
  const [rest, setRest] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [stageCompact, setStageCompact] = useState(false);
  const collapseTimer = useRef(0);
  const finishIntro = useCallback(() => {
    setIntroDone(true);
    clearTimeout(collapseTimer.current);
    collapseTimer.current = window.setTimeout(() => setStageCompact(true), 300);
  }, []);
  function compactNow() {
    clearTimeout(collapseTimer.current);
    setIntroDone(true);
    setStageCompact(true);
  }
  const paper = useRef<HTMLDivElement>(null);
  const catchTimer = useRef(0);
  const [toss, setToss] = useState<{ pet: WorryPet; id: string; style: CSSProperties } | null>(null);
  function handOff(id: string, pet: WorryPet, from: HTMLElement) {
    const frame = paper.current?.getBoundingClientRect();
    const seat = paper.current?.querySelector(`.bench-seat[data-speaker="${pet}"]`)?.getBoundingClientRect();
    if (!frame || !seat || !onDispose) return;
    const start = from.getBoundingClientRect();
    const x = start.left + start.width / 2, y = start.top + start.height / 2;
    const dx = seat.left + seat.width / 2 - x, dy = seat.top + seat.height / 2 - y;
    setToss({ id, pet, style: { left: x - frame.left, top: y - frame.top,
      "--dx": `${dx}px`, "--dy": `${dy}px`, "--mx": `${dx * .51}px`, "--my": `${dy * .6 - 48}px` } as CSSProperties });
    onDispose(id, pet);
    playPetSound(pet === "owl" ? "stamp" : "sticker_plop");
    clearTimeout(catchTimer.current);
    catchTimer.current = window.setTimeout(() => setToss(null), 1500);
  }
  useEffect(() => () => { clearTimeout(collapseTimer.current); clearTimeout(catchTimer.current); }, []);
  const restTrigger = useRef<HTMLButtonElement>(null);
  function leaveRest() {
    onRestChange?.(false);
    setRest(false);
    requestAnimationFrame(() => restTrigger.current?.focus());
  }
  const vibe = resolveVibe(chat?.floor ?? "", room?.conversation?.need ?? "");
  const [leaving, setLeaving] = useState(false);
  const closing = useRef(0);
  function fold() {
    if (leaving) return;
    playback.cancel();
    onFoldStart?.();
    if (reduced) {
      onClose();
      return;
    }
    setLeaving(true);
    closing.current = window.setTimeout(onClose, 320);
  }
  useEffect(() => () => clearTimeout(closing.current), []);
  const [cardOpen, setCardOpen] = useState(!!room?.committed && !room?.conversation);
  const entry = useRef<HTMLInputElement>(null);
  const [addressNotice, setAddressNotice] = useState("");
  const [nudgedPet, setNudgedPet] = useState<Speaker | null>(null);
  const [addressed, setAddressed] = useState(false);
  const feedback = useRef({ seat: 0, compose: 0 });
  useEffect(() => {
    const timers = feedback.current;
    return () => {
      clearTimeout(timers.seat);
      clearTimeout(timers.compose);
    };
  }, []);
  const cardRef = useRef<HTMLDivElement>(null),
    composing = useRef(false);
  const thread = useThreadScroll(room?.turns);
  const flowId = useId();
  const r = room?.result,
    turns = room?.turns,
    started = !!turns?.length,
    personal = !room?.context.length,
    readerLed = !!room?.conversation || personal;
  const finished = !!room && !!r && room.cursor >= r.dialogues.length,
    cardAvailable = !!r && (finished || readerLed);
  const playback = useOpeningPlayback(room, article?.onAdvance,
    (introDone || !!reduced || !onSticker) && !leaving && !rest && !publicTopic, !!reduced, draft);
  useEffect(() => {
    if (cardOpen && cardRef.current) {
      thread.markAway();
      cardRef.current.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [cardOpen]);
  function locateQuote(q: QuoteRef) {
    const m = room?.bookmark;
    return article && m && q.kind === "bookmark" && q.sourceUrl === m.url && q.excerpt === m.excerpt
      ? () => article.onLocate(m)
      : undefined;
  }
  const pinnedEvidence = turns?.some((t) => t.quoteRef && locateQuote(t.quoteRef));
  function attachment(t: Turn) {
    const q = t.quoteRef,
      locate = q && locateQuote(q);
    return (
      <>
        {q &&
          (locate && room?.bookmark ? (
            <button className="paper-link" onClick={locate}>核对夹下的原句 ↗</button>
          ) : (
            <Evidence quote={q} />
          ))}
        {t.speaker === "shiba" && t.kind === "script" && !t.sticker && r && (
          <Sources sources={r.curatedSources} originalUrl={room?.context.at(-1)?.url} />
        )}
      </>
    );
  }
  const inputs = !!room && !leaving;
  function spotlight(pet: Speaker) {
    clearTimeout(feedback.current.seat);
    setNudgedPet(pet);
    feedback.current.seat = window.setTimeout(() => setNudgedPet(null), 1350);
  }
  function address(pet: Speaker) {
    if (!inputs || composing.current) return;
    playback.cancel();
    const salutation = Object.values(names)
      .map((name) => `${name}，`)
      .find((prefix) => draft.startsWith(prefix));
    const next = `${names[pet]}，${salutation ? draft.slice(salutation.length) : draft}`;
    entry.current?.focus({ preventScroll: true });
    if (next.length > 400) {
      setAddressNotice("草稿已满，原话已保留。");
      return;
    }
    onDraftStart?.();
    setAddressNotice("");
    setDraft(next);
    spotlight(pet);
    clearTimeout(feedback.current.compose);
    setAddressed(true);
    feedback.current.compose = window.setTimeout(() => setAddressed(false), 420);
  }
  function submit() {
    if (!inputs || chat?.checking || !draft.trim() || composing.current) return;
    playback.cancel();
    setCardOpen(false);
    setAddressNotice("");
    setNudgedPet(null);
    compactNow();
    onSay(draft);
    setDraft("");
  }
  return (
    <PaperDialog
      label="毛茸茸小屋"
      className={"room-dialog" + (rest ? " resting" : "") + (leaving ? " folding" : "")}
      onClose={rest ? leaveRest : fold}
    >
      {rest && <RainyRest onBack={leaveRest} />}
      <div ref={paper} className="cabin-paper" data-empty={!started} data-chat-first={stageCompact && personal && started && !publicTopic && !room?.bookmark} hidden={rest} inert={leaving || rest}>
        <div
          className="cabin-shell-bg"
          aria-hidden="true"
          style={{ backgroundImage: `url("${art.shell}"), url("${art.clouds}")` }}
        />
        <div className="roof-words">THE READING ROOM</div>
        <header className="room-title">
          <h2>毛茸茸圆桌</h2>
          {chat?.model && (
            <small className="model-live-pill" title={`真模型在线 · ${chat.model}`} aria-label={`${modelLabel(chat.model)} 真模型在线`}>
              {modelLabel(chat.model)} 在线
            </small>
          )}
          {onSticker && (
            <>
              <small className={`vibe-pill${chat?.model ? " pet-test-floor" : ""}`} data-vibe={vibe}
                title={chat?.model ? `在线伙伴 · ${chat.model}` : undefined}>
                {!started ? "小屋很安静" : vibe === "cozy" ? "安静陪着你" : "聊着呢"}
              </small>
              <button
                className="rest-trigger"
                ref={restTrigger}
                onClick={() => {
                  onDraftStart?.();
                  onRestChange?.(true);
                  setRest(true);
                }}
              >
                坐一会儿
              </button>
              <SoundToggle />
            </>
          )}
          <button className="icon-b" onClick={fold} aria-label="关闭小屋">
            <X size={17} />
          </button>
        </header>
        {toss && !reduced && <span key={toss.id} className="worry-flight" style={toss.style} aria-hidden="true">🗞️</span>}
        <RoomScene
          compact={stageCompact} introDone={introDone} onIntroDone={finishIntro}
          onToggle={() => { clearTimeout(collapseTimer.current); setStageCompact(v => !v); }}
          beat={turns?.length ?? 0} beatId={turns?.at(-1)?.id}
          emotion={turns?.at(-1)?.emotion ?? detectEmotion(turns?.findLast(t => t.speaker === "user")?.text ?? "")}
          worryTarget={toss?.pet}
          alive={!!onSticker}
          nudgedPet={nudgedPet}
          speaker={turns?.at(-1)?.speaker}
          rest={rest}
          onAddress={address}
        />
        <div className="room-context" data-personal={personal && !publicTopic}>
          <BookOpen size={14} />
          {(!personal || publicTopic) && <span>{publicTopic ? "桌边旁听" : "刚刚读到"}</span>}
          <b>{publicTopic ?? (personal ? "窗边随聊" : room?.bookmark?.title ?? room?.title)}</b>
          {article && room?.bookmark ? (
            <button className="context-source" onClick={() => article.onLocate(room.bookmark!)}>原文 ↗</button>
          ) : room?.context.at(-1) && (
            <a className="context-source" href={readingHref(room.context.at(-1)!.url)} target="_blank" rel="noreferrer">原文 ↗</a>
          )}
          {article && !personal && !publicTopic && (
            <button className="context-drop" aria-label="不带这篇文章，自由闲聊" title="切回自由闲聊"
              onClick={() => { playback.cancel(); article.onPersonal(); }}>×</button>
          )}
        </div>

        {article && room?.bookmark && (
          <BookmarkTicket verified={pinnedEvidence} mark={room.bookmark} onLocate={() => article.onLocate(room.bookmark!)} />
        )}
        {started && (
          <div className="thread-bar">
            <span className="thread-heading">
              <MessageSquare size={14} aria-hidden="true" />
              圆桌群聊 <small className="thread-count">{turns.length} 条</small>
              <small className="thread-tip">点谁，谁接话</small>
            </span>
            {thread.away && (
              <button
                type="button"
                className="thread-latest"
                aria-controls={flowId}
                onClick={thread.followLatest}
              >
                <ArrowDown size={13} aria-hidden="true" />
                {thread.unread ? `${thread.unread} 条新消息` : "回到最新"}
              </button>
            )}
          </div>
        )}
        <div
          className="room-flow"
          id={flowId}
          ref={thread.viewport}
          onScroll={thread.onScroll}
          tabIndex={0}
          aria-label="小屋内容"
          role="region"
        >
          <div className="room-flow-content" ref={thread.content}>
            {publicTopic && inputs && publicDesk}
            {!started && personal && !publicTopic && (
              <div className="window-welcome">
                <p>来啦，坐会儿。今天过得怎么样？</p>
                <span>不用带文章，想聊什么直接说。</span>
              </div>
            )}
            {memorySlip}
            {!publicTopic && inputs && publicDesk}
            {inputs && cabinExtras}
            {!publicTopic && article && room && !personal && (started || readerLed) && (
              <details className="context-details">
                <summary>这次读到的 · {room.context.length}</summary>
                {room.context.map((t) => (
                  <a key={t.url} href={readingHref(t.url)} target="_blank" rel="noreferrer">
                    {t.title} ↗
                  </a>
                ))}
                {!r && readerLed && (
                  <button className="paper-link" onClick={article.onRetry} disabled={loading}>
                    {loading ? "正在整理原文…" : "单独整理这篇的资料 →"}
                  </button>
                )}
                {r?.meta.degraded && <p>{r.meta.note || "本轮仅使用已取得的材料。"}</p>}
                {readerLed && cardAvailable && !cardOpen && (
                  <button className="paper-link" onClick={() => setCardOpen(true)}>
                    查看这篇的掌控卡 →
                  </button>
                )}
                <button className="paper-link" onClick={article.onPersonal}>
                  先随便聊聊
                </button>
              </details>
            )}
            {!publicTopic && article && cardOpen && room && cardAvailable && (
              <div ref={cardRef}>
                <ControlCard
                  onOpenJournal={onOpenJournal}
                  room={room}
                  busy={article.choosing}
                  onChoose={article.onChoose}
                  onCommit={article.onCommit}
                />
              </div>
            )}
            {article && error && (!readerLed || cardOpen) && (
              <p className="room-error" role="status">
                {error} {room && !r && <button onClick={article.onRetry}>再试一次</button>}
              </p>
            )}
            <div className={!readerLed && started ? "opening-transcript" : undefined}>
              <RoundThread
                turns={turns ?? []}
                alive={!!onSticker}
                vibe={vibe}
                onReplay={spotlight}
                onHandOff={onDispose ? handOff : undefined}
                attachment={attachment}
                onAddress={address}
                onOpenPick={onOpenPick}
              />
              {playback.next && (
                <div className="opening-pulse" data-paused={playback.paused}>
                  <span role="status">{playback.paused ? "留个空，等你" : `${names[playback.next]}正在接话…`}</span>
                  <button type="button" onClick={playback.paused ? playback.resume : playback.pause}>
                    {playback.paused ? "继续" : "暂停"}
                  </button>
                </div>
              )}
              {!readerLed && finished && !cardOpen && (
                <button className="room-continue is-primary" onClick={() => setCardOpen(true)}>
                  接过看山的掌控卡 <ArrowRight size={15} />
                </button>
              )}
            </div>
            {chat?.model && chat.floor === "offer" && !chat.busy && !draft.trim() && (
              <button type="button" className="paper-link" onClick={chat.onPass}>听另一位接话</button>
            )}
          </div>
        </div>
        {chat?.busy && <small className="compose-notice" role="status">伙伴在想怎么接…</small>}
        {chat?.notice && (
          <p className="room-error" role="status">
            {chat.notice}
          </p>
        )}
        {addressNotice && (
          <small className="address-notice" role="status">
            {addressNotice}
          </small>
        )}
        {quoteDraft && (
          <div className="quoted-memory" role="status">
            <span>
              已放进输入框，等你发送
            </span>
            <button type="button" onClick={quoteDraft.onRemove}>
              撤下
            </button>
          </div>
        )}
        <footer className="room-footer">
          {room && <form
            className="chat-compose"
            data-addressed={addressed}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input
              ref={entry}
              value={draft}
              autoComplete="off"
              spellCheck={false}
              maxLength={400}
              onCompositionStart={() => {
                composing.current = true;
                playback.pause();
                onDraftStart?.();
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  (e.nativeEvent.isComposing ||
                    e.nativeEvent.keyCode === 229 ||
                    composing.current)
                )
                  e.preventDefault();
              }}
              onChange={(e) => {
                setAddressNotice("");
                if (e.target.value.trim()) playback.pause();
                onDraftStart?.();
                setDraft(e.target.value);
              }}
              aria-label="我也说一句"
              placeholder="说点什么…"
            />
            {onSticker && (
              <StickerPicker
                onPick={(s) => {
                  onDraftStart?.();
                  playback.cancel();
                  compactNow();
                  onSticker(s);
                }}
              />
            )}
            {onSaveDiary && (
              <button type="button" className="compose-diary" aria-label="收进手账" title="存进糯糯手账" onClick={onSaveDiary}>
                <Bookmark size={17} />
              </button>
            )}
            <button
              className="compose-send"
              disabled={!draft.trim() || chat?.checking}
              aria-label="发送消息"
            >
              发送
            </button>
          </form>}
        </footer>
      </div>
    </PaperDialog>
  );
}
