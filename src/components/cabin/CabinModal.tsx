"use client";
import { readingHref } from "@/lib/public-exhibit";
import { type CSSProperties, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUp, BookOpen, MessageSquare, Feather, X } from "lucide-react";
import { BookmarkTicket } from "@/components/companion/PassageBookmark";
import type { PassageBookmark, QuoteRef, Speaker } from "@/types";
import { art } from "@/lib/art";
import type { TableReading } from "@/lib/table-reading";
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
  onNext: () => void;
  onChoose: (c: { id: string; label: string }) => void;
  onCommit: () => void;
  onLocate: (m: PassageBookmark) => void;
  choosing: boolean;
};

function leadSentence(text: string, fallback: string) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return fallback;
  const sentence = clean.match(/^[^。！？!?]{0,57}[。！？!?]/u);
  if (sentence) return sentence[0];
  const chars = Array.from(clean);
  return chars.length > 56 ? `${chars.slice(0, 56).join("")}……` : clean;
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
    preview?: TableReading | null;
    shared?: boolean;
    onToggleReading?: () => void;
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
            <BookmarkTicket verified mark={room.bookmark} onLocate={locate} />
          ) : (
            <Evidence quote={q} />
          ))}
        {t.speaker === "shiba" && t.kind === "script" && !t.sticker && r && (
          <Sources sources={r.curatedSources} />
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
      <div ref={paper} className="cabin-paper" data-chat-first={stageCompact && personal && started && !publicTopic && !room?.bookmark} hidden={rest} inert={leaving || rest}>
        <div
          className="cabin-shell-bg"
          aria-hidden="true"
          style={{ backgroundImage: `url("${art.shell}"), url("${art.clouds}")` }}
        />
        <div className="roof-words">THE READING ROOM</div>
        <header className="room-title">
          <h2>毛茸茸圆桌</h2>
          {onSticker && (
            <>
              <small className="vibe-pill" data-vibe={vibe}>
                {vibe === "cozy" ? "安静陪着你" : "热闹闲聊中"}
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
        <div className="room-context">
          <BookOpen size={14} />
          <span>
            {room?.bookmark
              ? "原句书签"
              : publicTopic
                ? "桌边旁听"
                : personal
                  ? "不带文章"
                  : room?.context.at(-1)?.origin === "sample"
                    ? "原文"
                    : "刚刚读到"}
          </span>
          <b>{publicTopic ?? room?.title ?? "窗边随聊"}</b>
          {article && room?.bookmark && (
            <button className="pinned-source" onClick={() => article.onLocate(room.bookmark!)}>
              <q>{room.bookmark.excerpt}</q>
              <span>查看原文 ↗</span>
            </button>
          )}
        </div>

        {started && (
          <div className="thread-bar">
            <span className="thread-heading">
              <MessageSquare size={14} aria-hidden="true" />
              圆桌群聊 <small className="thread-count">{turns.length} 条</small>
              <small className="thread-tip">点谁，谁接话</small>
            </span>
            {thread.away ? (
              <button
                type="button"
                className="thread-latest"
                aria-controls={flowId}
                onClick={thread.followLatest}
              >
                <ArrowDown size={13} aria-hidden="true" />
                {thread.unread ? `${thread.unread} 条新消息` : "回到最新"}
              </button>
            ) : (
              (article || publicDesk || cabinExtras || memorySlip) && (
                <button type="button" aria-controls={flowId} onClick={thread.showDesk}>
                  工具
                </button>
              )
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
            {!publicTopic && chat?.model && chat.preview && (
              <section className="table-reading" data-shared={!!chat.shared} aria-label="本桌选段">
                <div>
                  <strong>{chat.shared ? "桌上原句" : "要一起读这段吗？"}</strong>
                  <button type="button" aria-pressed={!!chat.shared} onClick={chat.onToggleReading}>
                    {chat.shared ? "撤下原句" : "把这段放上桌"}
                  </button>
                </div>
                <small>《{chat.preview.title}》</small>
                <q>{chat.preview.excerpt}</q>
                <small>
                  {chat.shared
                    ? "这句已放上桌，随时可以撤下。"
                    : "放上桌的原句，聊到原文时才会一起看。"}
                </small>
              </section>
            )}
            {article && room?.bookmark && !readerLed && !pinnedEvidence && (
              <BookmarkTicket
                mark={room.bookmark}
                onLocate={() => article.onLocate(room.bookmark!)}
              />
            )}
            {personal && !started ? (
              <div className="gather-note window-welcome">
                <small>
                  <Feather size={13} /> 糯糯把椅子挪近了一点
                </small>
                <p>来啦，坐会儿。今天过得怎么样？</p>
                <span>不用先带一篇文章，心里挂着什么小事都可以慢慢说。</span>
              </div>
            ) : !started && room?.bookmark ? null : !started && room && article ? (
              <div className="gather-note">
                {!(chat?.model && chat.preview) && (
                  <>
                    <small>
                      <Feather size={13} /> 看山替你抄下这一句
                    </small>
                    <p>
                      {leadSentence(
                        room.context.at(-1)?.contentText ?? "",
                        room.context.at(-1)?.title ?? "",
                      )}
                    </p>
                    <span>
                      {room.context.at(-1)?.origin === "sample"
                        ? "想聊随时开口。"
                        : r || loading
                          ? "看山正在翻这篇，茶先温着。"
                          : "点开聊才会递上这段摘录，放心。"}
                    </span>
                  </>
                )}
                <button className="paper-link" onClick={article.onPersonal}>
                  不带文章，去窗边坐坐 →
                </button>
              </div>
            ) : null}
            {memorySlip}
            {!publicTopic && inputs && publicDesk}
            {inputs && cabinExtras}
            {!publicTopic && article && room && !personal && (started || readerLed) && (
              <details className="context-details">
                <summary>本轮阅读与原帖 · {room.context.length}</summary>
                {readerLed && room.bookmark && !pinnedEvidence && (
                  <BookmarkTicket
                    mark={room.bookmark}
                    onLocate={() => article.onLocate(room.bookmark!)}
                  />
                )}
                {room.context.map((t) => (
                  <a key={t.url} href={readingHref(t.url)} target="_blank" rel="noreferrer">
                    {t.title} ↗
                  </a>
                ))}
                {r && (
                  <p>
                    {r.radar.summaryTag}
                    {room.context.at(-1)?.origin !== "sample" &&
                      ` · 干货 ${r.radar.drynessScore} / 情绪 ${r.radar.anxietyScore} / 引流线索 ${r.radar.adRiskScore}`}
                  </p>
                )}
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
                  不带文章，去窗边坐坐 →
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
          </div>
        </div>
        <footer className="room-footer">
          {room && (
              <>
                {article && !readerLed && !started && (
                  <button
                    className="room-continue is-primary"
                    disabled={loading || !!draft.trim()}
                    onClick={article.onNext}
                  >
                    {loading ? "看山正在翻阅原帖…" : "开聊 · 听糯糯说"}
                    <ArrowRight size={17} />
                  </button>
                )}
                {article && !readerLed && started && !finished && (
                  <button
                    className="room-continue"
                    disabled={!!draft.trim()}
                    onClick={article.onNext}
                  >
                    听下一句{" "}
                    <small>
                      {room.cursor} / {r?.dialogues.length}
                    </small>
                    <ArrowRight size={15} />
                  </button>
                )}
                {!readerLed && finished && !cardOpen && (
                  <button className="room-continue is-primary" onClick={() => setCardOpen(true)}>
                    接过看山的掌控卡 <ArrowRight size={15} />
                  </button>
                )}
                {publicTopic ? (
                  <div className="reader-floor">
                    <i />
                    桌边旁听 · 只用这道题的公开材料
                  </div>
                ) : chat?.model ? (
                  <div className="reader-floor pet-test-floor">
                    <span
                      role="status"
                      title={`在线伙伴 · ${chat.model}`}
                    >
                      <i /> 在线伙伴 ·{" "}
                      {chat.busy
                        ? "正在接话…"
                        : chat.floor === "reader"
                          ? "话头留给你，不急着回。"
                          : chat.shared
                            ? "选段已放好，按需共读"
                            : "想聊随时开口。"}
                    </span>
                    {chat.floor === "offer" && !chat.busy && !draft.trim() && (
                      <button type="button" className="paper-link" onClick={chat.onPass}>
                        听另一位接话
                      </button>
                    )}
                  </div>
                ) : (
                  readerLed && (
                    <div className="reader-floor" data-quiet-hint={!chat?.checking && started}>
                      <i />
                      {chat?.checking
                        ? "正在确认接话方式…"
                        : started
                          ? "话头留给你，慢慢想，不着急回。"
                          : "窗边的椅子一直空着，想到哪句都可以开口。"}
                    </div>
                  )
                )}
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
                      {quoteDraft.online
                        ? "近况已放入草稿。按发送后，在线伙伴才会读到这句话。"
                        : "近况已放入草稿。可以改写，发送前不会进入聊天。"}
                    </span>
                    <button type="button" onClick={quoteDraft.onRemove}>
                      撤下
                    </button>
                  </div>
                )}
                <form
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
                      onDraftStart?.();
                      setDraft(e.target.value);
                    }}
                    aria-label="我也说一句"
                    placeholder={started ? "我也说一句…" : "从你想说的那句开始…"}
                  />
                  {onSticker && (
                    <StickerPicker
                      onPick={(s) => {
                        onDraftStart?.();
                        compactNow();
                        onSticker(s);
                      }}
                    />
                  )}
                  {onSaveDiary && (
                    <button type="button" className="compose-diary" onClick={onSaveDiary}>
                      <BookOpen size={15} />
                      收进手账
                    </button>
                  )}
                  <button
                    className="compose-send"
                    disabled={!draft.trim() || chat?.checking}
                    aria-label="发送消息"
                  >
                    发送
                  </button>
                </form>
              </>
          )}
        </footer>
      </div>
    </PaperDialog>
  );
}
