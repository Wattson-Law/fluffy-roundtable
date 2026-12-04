"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { ArrowUpRight, BookOpen, Bookmark, Library } from "lucide-react";
import { CabinModal } from "@/components/cabin/CabinModal";
import { NuonuoDiaryDock } from "@/components/companion/NuonuoDiaryDock";
import { KanshanDock } from "@/components/companion/KanshanDock";
import { PartnerGuide } from "@/components/companion/PartnerGuide";
import { ListeningDesk } from "@/components/companion/ListeningDesk";
import { useListeningTopics } from "@/components/companion/useListeningTopics";
import { ThoughtShelf } from "@/components/companion/ThoughtShelf";
import { saveReaderThought, removeReaderThought, type ReaderThought } from "@/lib/reader-thoughts";
import { MemoryShelf, MemorySlip } from "@/components/companion/MemoryShelf";
import { editMemory, reviseMemory, type MemoryAction, type SharedMemory } from "@/lib/shared-memory";
import { ReadingNotebook } from "@/components/companion/ReadingNotebook";
import { usePetDialogue } from "@/components/companion/usePetDialogue";
import { useCatDelivery } from "@/components/companion/useCatDelivery";
import { CatJournalDrawer } from "@/components/journal/CatJournalDrawer";
import { useArticleView } from "@/components/zhihu-sim/useArticleView";
import { CommunityFeed } from "@/components/zhihu-sim/CommunityFeed";
import { QuestionDetail } from "@/components/zhihu-sim/QuestionDetail";
import { TopSearchBar } from "@/components/zhihu-sim/TopSearchBar";
import {
  addJournal,
  clearCompanion,
  getBook,
  getHistory,
  getJournal,
  getTrail,
  sessionRoomKey,
  shelfArticleKey,
  memoryOnly,
  pushTrail,
  rememberSeat,
  seatedRoom,
  STORAGE_KEY_LIST,
  STORE_EVENT,
  updateBook,
} from "@/lib/storage";
import {
  acceptChoice,
  changeRoom,
  dismissNote,
  takeNote,
  duties,
  emptyBook,
  names,
  nextLine,
  setNotes,
  startThread,
  recordListeningTurn,
  withResult,
  type Book,
  type Room,
} from "@/lib/companion";
import { bookmarkKey, requestFocus } from "@/lib/bookmarks";
import { focusRound } from "@/lib/focused-round";
import { PassageDialog } from "@/components/companion/PassageBookmark";
import { localDateKey, getDiaryDays, upsertTodayDiary, clipToToday } from "@/lib/storage";
import { art } from "@/lib/art";
import { editorialCatalog, publicExhibit, reviewEdition } from "@/lib/public-exhibit";
import { libraryToReading, type ReaderLibraryItem } from "@/lib/reader-account";
import { catalogRound, readingItems } from "@/lib/hot-feed-data";
import { sampleRound } from "@/lib/reading-samples";
import type {
  HotItem,
  JournalEntry,
  PassageBookmark,
  ReadingTrailItem,
  RoundtableResult,
  Speaker,
  ZhihuItem,
} from "@/types";

type Overlay = "cabin" | "shelf" | "profile" | "journal" | "friends" | null;
function pickKeepsake(room: Room): JournalEntry["keepsake"] {
  for (const speaker of ["purr_cat", "shiba", "kanshan"] as const) {
    const personal = room.turns.findLast(
      (t) => t.speaker === speaker && (t.kind === "reply" || t.kind === "note") && t.text.trim(),
    );
    if (personal) return { speaker, text: clipKeepsake(personal.text) };
  }
  const openingCat = room.turns.find((t) => t.speaker === "purr_cat" && t.text.trim());
  if (openingCat) return { speaker: "purr_cat", text: clipKeepsake(openingCat.text) };
  for (const speaker of ["shiba", "kanshan"] as const) {
    const turn = room.turns.findLast((t) => t.speaker === speaker && t.text.trim());
    if (turn) return { speaker, text: clipKeepsake(turn.text) };
  }
  const cat = room.result?.dialogues.find((d) => d.speaker === "purr_cat" && d.text.trim());
  if (cat) return { speaker: cat.speaker, text: clipKeepsake(cat.text) };
}
function clipKeepsake(raw: string) {
  const chars = Array.from(raw.trim());
  return chars.length > 90 ? chars.slice(0, 90).join("") + "…" : chars.join("");
}

export default function Home() {
  const [resting, setResting] = useState(false);
  const [dayCount, setDayCount] = useState(0);
  const [ready, setReady] = useState(false);
  const [justCommitted, setJustCommitted] = useState(false);
  const [viewing, setViewing] = useState<PassageBookmark | null>(null);
  const [partner, setPartner] = useState<Speaker>("purr_cat");
  function meet(s: Speaker) {
    setPartner(s);
    setOverlay("friends");
  }
  const [hot, setHot] = useState<HotItem[]>([]),
    [live, setLive] = useState(false);
  const { question, answers, answersLoading, openHot, openPick, openQuestion, openSample, home } = useArticleView();
  const [feedTab, setFeedTab] = useState<"hot" | "editors">("hot");
  const [history, setHistory] = useState<ReadingTrailItem[]>([]),
    [journal, setJournal] = useState<JournalEntry[]>([]),
    [book, setBook] = useState<Book>(emptyBook),
    [recentCount, setRecentCount] = useState(0),
    [temporary, setTemporary] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null),
    [key, setKey] = useState<string | null>(null),
    [loading, setLoading] = useState(false),
    [choosing, setChoosing] = useState(false),
    [folding, setFolding] = useState(false),
    [error, setError] = useState<string | null>(null),
    [drafts, setDrafts] = useState<Record<string, string>>({});
  // A quoted memory is a reader-editable draft, never an attached profile or a saved transcript.
  const [quoted, setQuoted] = useState<{ key: string; memory: SharedMemory; value: string } | null>(null);
  const reportReq = useRef<AbortController | null>(null),
    choiceReq = useRef<AbortController | null>(null);
  const chat = usePetDialogue();
  const room = book.threads.find((t) => t.key === key);
  const [thoughtEditing, setThoughtEditing] = useState(false);
  const desk = useListeningTopics({
    hot,
    live,
    roomKey: overlay === "cabin" && !folding ? key : null,
    onLine: (line, atKey) =>
      updateBook((b) =>
        recordListeningTurn(b, atKey, line.speaker, line.text, line.at, line.topic.url),
      ),
  });
  const pauseDesk = desk.stop;
  useEffect(() => {
    if (thoughtEditing) pauseDesk();
  }, [thoughtEditing, pauseDesk]);
  const [quoteCount, setQuoteCount] = useState(0);
  function currentQuote(memories: Book["memories"]) {
    return quoted && quoted.key === key && memories?.some(m => m.id === quoted.memory.id &&
      m.sourceTurn === quoted.memory.sourceTurn && m.label === quoted.memory.label) ? quoted : null;
  }
  const quoteDraft = currentQuote(book.memories);
  const draft = quoteDraft?.value ?? (key ? (drafts[key] ?? "") : "");
  useEffect(() => {
    function sync() {
      const days = getDiaryDays();
      setDayCount(days.length);
      setQuoteCount(days.find(d => d.date === localDateKey())?.clips?.length ?? 0);
      setHistory(getHistory());
      setRecentCount(getTrail().length);
      setJournal(getJournal());
      setBook(getBook());
      setTemporary(memoryOnly());
    }
    function storage(e: StorageEvent) {
      if (!e.key || STORAGE_KEY_LIST.includes(e.key)) sync();
    }
    sync();
    setReady(true); // The initial HTML is readable; do not offer buttons before their handlers are attached.
    window.addEventListener(STORE_EVENT, sync);
    window.addEventListener("storage", storage);
    const c = new AbortController();
    if (!editorialCatalog) {
      void fetch("/api/zhihu/hot?limit=30", { signal: c.signal })
        .then((r) => r.json())
        .then((j) => {
          if (c.signal.aborted) return;
          setHot(j.degraded === false && Array.isArray(j.items) ? j.items : []);
          setLive(j.degraded === false && !!j.items?.length);
        })
        .catch(() => {});
    }
    return () => {
      c.abort();
      reportReq.current?.abort();
      choiceReq.current?.abort();
      window.removeEventListener(STORE_EVENT, sync);
      window.removeEventListener("storage", storage);
    };
  }, []);
  useCatDelivery({
    activeKey: overlay === "cabin" ? key : null,
    busy:
      resting || !!viewing ||
      thoughtEditing ||
      desk.searching ||
      !!desk.topic ||
      overlay === "friends" ||
      overlay === "shelf" ||
      overlay === "profile" ||
      !!quoteDraft?.value.trim() ||
      overlay === "journal" ||
      (overlay === "cabin" &&
        (!room?.turns.length || (!!room.result && !room.conversation && room.cursor < room.result.dialogues.length) || loading || choosing || folding || chat.busy)) ||
      Object.values(drafts).some((v) => !!v.trim()),
  });
  useEffect(() => {
    if (overlay === "cabin" && key && book.pending?.key === key)
      updateBook((b) => (b.pending?.key === key ? dismissNote(b) : b));
  }, [overlay, key, book.pending?.key]);
  const read = useCallback(
    (item: ZhihuItem) => {
      setJustCommitted(false);
      pushTrail(item, question ?? undefined);
    },
    [question],
  );
  const recentHuman = room?.turns.findLast((t) => t.speaker === "user");
  const newMemory = book.memories?.find((m) => m.sourceTurn === recentHuman?.id);
  function manageMemory(id: string, action: MemoryAction) {
    chat.resetDialogue();
    updateBook((b) => editMemory(b, id, action, Date.now()));
  }
  function saveThought(thought: ReaderThought) {
    const b = updateBook((b) => ({ ...b, thoughts: saveReaderThought(b.thoughts, thought) }));
    return !!b.thoughts?.some((t) => t.id === thought.id);
  }
  function discussThought(thought: ReaderThought) {
    // Opening a note never sends it. Even this explicit next step only prepares an editable draft.
    const id = sessionRoomKey();
    openRoom([], id);
    setDrafts((prev) => ({ ...prev, [id]: thought.text }));
  }
  function discussMemory(memory: SharedMemory) {
    const id = sessionRoomKey();
    openRoom([], id);
    setQuoted({ key: id, memory, value: `上次我提过「${memory.label}」。今天想接着聊聊。` });
  }
  /** One item from the reader's own Zhihu library: the clicked article only, never the whole shelf. */
  function bringFromLibrary(item: ReaderLibraryItem) {
    const row = pushTrail(libraryToReading(item)).find((t) => t.url === item.url);
    if (row) openRoom([row], shelfArticleKey(row));
  }
  function fromShelf(item: ReadingTrailItem) {
    openRoom([item], shelfArticleKey(item));
  }
  function stopChoice() {
    choiceReq.current?.abort();
    setChoosing(false);
  }
  function takePublicFloor() {
    stopChoice();
    chat.enterRoom(); // Switching the table to a different public topic retires the article.
    setError(null);
  }
  function cancelRoomRequests() {
    desk.cancel();
    chat.enterRoom();
    reportReq.current?.abort();
    stopChoice();
    setLoading(false);
  }
  function close() {
    setQuoted(null);
    cancelRoomRequests();
    setOverlay(null);
    setError(null);
    if (overlay === "cabin")
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          document.querySelector<HTMLButtonElement>(".window-dock .window-pet")?.focus({ preventScroll: true });
      });
  }
  // This callback is the entire autoplay transport: it can only read/write the local book.
  const advanceOpening = useCallback((key: string, cursor: number) => {
    updateBook(b => {
      const t = b.threads.find(t => t.key === key);
      if (!t || t.cursor !== cursor || t.conversation || !t.context.length || (!cursor && t.turns.length)) return b;
      if (cursor) return nextLine(b, key, Date.now());
      const last = t.context.at(-1)!;
      const result = last.origin === "sample" ? sampleRound([last]) : catalogRound(t.context, true);
      if (!result) return b;
      const round = t.bookmark ? focusRound(result, last, t.bookmark.excerpt) : result;
      const dialogues = round.dialogues.filter((line, i, all) => all.findIndex(v => v.speaker === line.speaker) === i);
      return nextLine(withResult(b, key, { ...round, dialogues }), key, Date.now());
    });
  }, []);
  async function analyze(t: Room) {
    const last = t.context.at(-1)!;
    const result = last.origin === "sample" ? sampleRound([last]) : catalogRound(t.context);
    if (result) {
      updateBook(b => withResult(b, t.key, t.bookmark ? focusRound(result, last, t.bookmark.excerpt) : result));
      return;
    }
    if (editorialCatalog) {
      setError("这一桌只聊手边的原文。");
      return;
    }
    reportReq.current?.abort();
    const c = new AbortController();
    reportReq.current = c;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/roundtable/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: c.signal,
        body: JSON.stringify({
          trail: t.context.map(
            ({ id, url, title, author, comments, authoritylevel, voteUpCount, contentText }) => ({
              id,
              url,
              title,
              author,
              comments,
              authoritylevel,
              voteUpCount,
              contentText,
            }),
          ),
          topicHint: t.title,
          ...(t.bookmark ? { focus: requestFocus(t.bookmark) } : {}),
        }),
      });
      const data = await res.json();
      if (c.signal.aborted) return;
      if (!res.ok || !Array.isArray(data.dialogues) || !data.dialogues.length) throw Error();
      updateBook(b => withResult(b, t.key, data as RoundtableResult));
    } catch {
      if (!c.signal.aborted) setError("这一桌还没连上。你的书签都在，可以再试一次。");
    } finally {
      if (!c.signal.aborted) setLoading(false);
    }
  }
  function openRoom(context?: ReadingTrailItem[], resumeKey?: string, bookmark?: PassageBookmark) {
    setQuoted(null);
    setJustCommitted(false);
    cancelRoomRequests();
    setError(null);
    setFolding(false);
    const reading = context ?? getTrail();
    const id =
      resumeKey ??
      (context === undefined ? seatedRoom() : undefined) ??
      sessionRoomKey(reading.at(-1)?.url);
    setKey(id);
    setOverlay("cabin");
    const b = updateBook((b) => startThread(b, id, reading, Date.now(), bookmark));
    const t = b.threads.find((v) => v.key === id);
    rememberSeat(t);
    chat.enterRoom(t);
  }
  function clip(item: ZhihuItem, mark: PassageBookmark) {
    // AnswerCard already recorded this visit; do not count it twice. The history keeps its usual prefix.
    const row =
      getHistory().find((t) => t.url === item.url) ??
      pushTrail(item, question ?? undefined).find((t) => t.url === item.url);
    if (!row) return;
    openRoom(
      [{ ...row, contentText: mark.before + mark.excerpt + mark.after }],
      sessionRoomKey(bookmarkKey(mark)),
      mark,
    );
  }
  async function choose(c: { id: string; label: string }) {
    if (!room || choosing || room.committed) return;
    const t = room;
    if (editorialCatalog) {
      if (t.result) updateBook((b) => acceptChoice(b, t.key, c.label,
        { text: `那就把「${c.label}」记在这张卡上。`, microAction: t.result!.controlCard.microAction },
        Date.now(), t.turns.at(-1)?.id));
      return;
    }
    chat.cancel();
    choiceReq.current?.abort();
    const controller = new AbortController();
    choiceReq.current = controller;
    setChoosing(true);
    setError(null);
    try {
      const res = await fetch("/api/roundtable/follow-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          choiceId: c.id,
          choiceLabel: c.label,
          topicTitle: t.title,
        }),
        signal: controller.signal,
      });
      const j = await res.json();
      if (!res.ok || !j.dialogue?.text || !j.microAction) throw Error();
      if (!controller.signal.aborted)
        updateBook((b) =>
          acceptChoice(
            b,
            t.key,
            c.label,
            { text: j.dialogue.text, microAction: j.microAction },
            Date.now(),
            t.turns.at(-1)?.id,
          ),
        );
    } catch {
      if (!controller.signal.aborted) setError("这次选择还没记下，可以再点一次。");
    } finally {
      if (!controller.signal.aborted) setChoosing(false);
    }
  }
  function commit() {
    if (!room?.result || room.committed) return;
    chat.cancel();
    const { result: r } = room;
    const sources = [
      ...new Map([...room.context, ...r.curatedSources].map((s) => [s.url, s])).values(),
    ];
    const keepsake = pickKeepsake(room);
    addJournal(
      {
        ...(keepsake ? { keepsake } : {}),
        topicTitle: r.topicTitle,
        ...(room.bookmark ? { bookmark: room.bookmark } : {}),
        oneLineTakeaway: r.controlCard.oneLineTakeaway,
        microAction: room.followUp?.microAction ?? r.controlCard.microAction,
        catBadgeTheme: r.controlCard.catBadgeTheme,
        catBadgeName: r.controlCard.catBadgeName,
        sources: sources.map(({ title, author, url }) => ({
          title,
          author,
          url,
        })),
      },
      `round:${room.key}`,
    );
    setJustCommitted(true);
    updateBook((b) =>
      changeRoom(b.pending?.key === room.key ? dismissNote(b) : b, room.key, (t) => ({
        ...t,
        committed: true,
        nudgedFor: t.turns.findLast((m) => m.kind === "typed")?.id ?? t.nudgedFor,
      })),
    );
  }
  const todayReads = history.filter(t => localDateKey(new Date(t.readAt)) === localDateKey());
  return (
    <MotionConfig reducedMotion="user">
      <div className="reading-app" inert={!ready}>
        <TopSearchBar
          onSearch={openQuestion}
          tab={feedTab} onTab={tab => {home(); setFeedTab(tab);}}
          onHome={home}
          onHistory={() => setOverlay("shelf")}
          onProfile={() => setOverlay("profile")}
          onJournal={() => setOverlay("journal")}
          journalCount={journal.length + dayCount}
          historyCount={history.length}
          onBringReading={bringFromLibrary}
        />
        <main className="reading-main">
          <div className="shelf-breadcrumb community-path">
            <Library size={14} /> 热榜广场 <i>/</i> {question ? "正在阅读" : "首页"}
            {(publicExhibit || reviewEdition) && <a
              className="prototype-link"
              href={publicExhibit ? "./roadshow.html" : "https://wattson-law.github.io/fluffy-roundtable/roadshow.html"}
              rel="noreferrer" referrerPolicy="no-referrer"
            >产品路演</a>}
          </div>
          {!question && <header className="community-title">
            <h1>阅读广场</h1>
            <div className="community-blurb"><p>想聊哪句，点右下看山；想存金句，叫醒<span className="diary-corner-desktop">右上</span><span className="diary-corner-mobile">左下</span>糯糯。</p>
              <button onClick={() => meet("purr_cat")}>认识四位伙伴 <ArrowUpRight size={13} /></button>
            </div>
          </header>}
          <div className="reading-columns">
            <div className="reading-feed">
              {question ? (
                <QuestionDetail
                  key={question}
                  title={question}
                  items={answers}
                  loading={answersLoading}
                  onBack={home}
                  onRead={read}
                  onClip={clip}
                  recordedUrls={new Set(history.map((t) => t.url))}
                  readerActive={!overlay}
                />
              ) : (
                <CommunityFeed tab={feedTab}
                  readUrls={new Set(history.map(t => t.url))} onHot={openHot} onSample={openSample} />
              )}
            </div>
            <aside className="reading-side">
              <div className="side-block">
                <h2>
                  <Bookmark size={17} /> 今日读过 <small>({todayReads.length})</small>
                </h2>
                {todayReads.length ? (
                  <ul>
                    {todayReads
                      .slice(-3)
                      .reverse()
                      .map((t) => (
                        <li key={t.url}>
                          <button onClick={() => fromShelf(t)}>{t.title}</button>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p>
                    读过的回答，会悄悄夹在这里。
                  </p>
                )}
                <button className="text-link" onClick={() => setOverlay("shelf")}>
                  翻开阅读记录 <ArrowUpRight size={14} />
                </button>
              </div>
              {!question && <><div className="side-block profile-invite">
                <h2>伴读档案</h2>
                <p>读过什么，归阅读记录。你和伙伴说过的重要近况，记在这里。</p>
                <button className="text-link" onClick={() => setOverlay("profile")}>看看伙伴记得什么 <ArrowUpRight size={14} /></button>
              </div>
              <div className="side-block roster">
                <div className="kicker">同桌伙伴</div>
                <h2>窗边的四位伙伴</h2>
                {(Object.keys(names) as Speaker[]).map((s) => (
                  <button className="roster-row" key={s} onClick={() => meet(s)}>
                    <img src={art.actions[s]} alt="" loading="lazy" />
                    <span>
                      <b>{names[s]}</b>
                      <small>{duties[s]}</small>
                    </span>
                  </button>
                ))}
              </div>
              <a
                className="prototype-link"
                href={publicExhibit ? "./roadshow.html#film" : "https://wattson-law.github.io/fluffy-roundtable/roadshow.html#film"}
                target="_blank"
                rel="noreferrer"
              >
                <BookOpen size={14} /> 看 45 秒样片 ↗
              </a></>}
            </aside>
          </div>
        </main>
        {!overlay && (
          <>
          <KanshanDock
            afterglow={justCommitted}
            count={recentCount}
            onOpen={() => openRoom()}
          />
          <NuonuoDiaryDock count={quoteCount} onOpen={() => setOverlay("journal")}
            invited={!!book.pending}
            onDismiss={() => updateBook(dismissNote)}
            onNote={() => {
              if (!book.pending) return;
              const id = book.pending.key;
              const target = seatedRoom() === id ? id : sessionRoomKey();
              updateBook((b) => takeNote(b, id, Date.now(), target));
              openRoom([], target);
            }}
          />
          </>
        )}
        {overlay === "cabin" && (
          <CabinModal
            onDispose={(id, pet) => key && updateBook(b => changeRoom(b, key, t => ({
              ...t, turns: t.turns.map(m => m.id === id && m.speaker === "user" ? { ...m, disposedTo: pet } : m),
            })))}
            onRestChange={setResting}
            onSticker={s => {if (key) chat.sendSticker(key,s);}}
            onSaveDiary={() => {
              if (room?.bookmark) clipToToday(room.bookmark);
              else {
                const thought = room?.turns.findLast(t => t.speaker !== "user" && t.kind !== "memory")?.text;
                if (thought) upsertTodayDiary({quote:thought,sourceTitle:room?.title});
              }
              cancelRoomRequests();
              setOverlay("journal");
            }}
            onOpenJournal={() => { cancelRoomRequests(); setOverlay("journal"); }}
            key={key ?? "empty"}
            room={room}
            publicTopic={desk.topic?.title}
            publicDesk={
              <fieldset className="listening-guard" disabled={thoughtEditing || !!draft.trim()}>
                <ListeningDesk
                  desk={desk}
                  onTakeFloor={takePublicFloor}
                  onCompose={() => {
                    if (key && !draft.trim()) setDrafts((d) => ({ ...d, [key]: "我来出题：" }));
                    document.querySelector<HTMLInputElement>(".chat-compose input")?.focus();
                  }}
                />
              </fieldset>
            }
            cabinExtras={
              room && (
                <ThoughtShelf
                  mode="cabin"
                  key={room.key}
                  room={room}
                  source={
                    desk.topic
                      ? desk.topic.url
                        ? { title: desk.topic.title, url: desk.topic.url }
                        : null
                      : room.context.at(-1)
                  }
                  thoughts={book.thoughts}
                  onSave={saveThought}
                  onEditingChange={setThoughtEditing}
                />
              )
            }
            memorySlip={
              newMemory ? (
                <MemorySlip memory={newMemory} undo={() => manageMemory(newMemory.id, "forget")} />
              ) : null
            }
            draft={draft}
            quoteDraft={quoteDraft ? { online: !!chat.model, onRemove: () => setQuoted(null) } : undefined}
            setDraft={(v) => {
              if (quoteDraft) {
                if (v) setQuoted({ ...quoteDraft, value: v });
                else setQuoted(null);
                return;
              }
              if (key) setDrafts((d) => ({ ...d, [key]: v }));
            }}
            onClose={close}
            onOpenPick={(id) => {
              if (!openPick(id)) return;
              setQuoted(null);
              cancelRoomRequests();
              setOverlay(null);
              setError(null);
              requestAnimationFrame(() => document.querySelector<HTMLElement>(".reader-article h1")?.focus({ preventScroll: true }));
            }}
            onFoldStart={() => {
              setFolding(true);
              cancelRoomRequests();
            }}
            onDraftStart={() => {
              stopChoice();
              desk.stop();
            }}
            onSay={(s) => {
              stopChoice();
              setError(null);
              if (!key) return;
              if (quoteDraft) {
                // Re-check current storage at send time too (a different tab may have just erased it).
                if (!currentQuote(getBook().memories)) { setQuoted(null); return; }
                setQuoted(null);
              }
              if (
                desk.handleText(s, () => {
                  takePublicFloor();
                  updateBook((b) => recordListeningTurn(b, key, "user", s.trim(), Date.now()));
                })
              )
                return;
              chat.send(key, s);
            }}
            chat={{
              model: chat.model,
              busy: chat.busy,
              checking: chat.checking,
              notice: chat.notice,
              floor: chat.floorFor(room),
              onPass: () => {
                if (key) chat.pass(key);
              },
            }}
            article={{
              loading,
              error,
              choosing,
              onPersonal: () => openRoom([], sessionRoomKey()),
              onRetry: () => {
                if (room?.context.length) void analyze(room);
              },
              onAdvance: advanceOpening,
              onChoose: choose,
              onCommit: commit,
              onLocate: setViewing,
            }}
          />
        )}
        {(overlay === "shelf" || overlay === "profile") && (
          <ReadingNotebook
            initialTab={overlay === "profile" ? "memory" : "reading"}
            history={history}
            book={book}
            temporary={temporary}
            thoughtPanel={
              <ThoughtShelf
                mode="shelf"
                thoughts={book.thoughts}
                onDiscuss={discussThought}
                onRemove={(id) =>
                  updateBook((b) => ({ ...b, thoughts: removeReaderThought(b.thoughts, id) }))
                }
              />
            }
            memoryPanel={
              <MemoryShelf
                book={book}
                onAction={manageMemory}
                onDiscuss={discussMemory}
                onEdit={(id, value) => {
                  chat.resetDialogue();
                  updateBook((b) => reviseMemory(b, id, value, Date.now()));
                }}
              />
            }
            onOpen={fromShelf}
            onResume={(id) => openRoom([], id)}
            onClose={close}
            onToggle={() => updateBook((b) => setNotes(b, !b.enabled))}
            onClear={() => {
              cancelRoomRequests();
              setJustCommitted(false);
              clearCompanion();
              setDrafts({});
              setKey(null);
            }}
          />
        )}
        {overlay === "friends" && <PartnerGuide initial={partner} onClose={close} />}
        {overlay === "journal" && (
          <CatJournalDrawer history={history} entries={journal} onClose={close} onLocate={setViewing} />
        )}
        {viewing && (
          <PassageDialog
            mark={viewing}
            body={
              [...answers, ...readingItems].find(
                (i) => i.url === viewing.url && i.id === viewing.sourceId,
              )?.contentText
            }
            onClose={() => setViewing(null)}
          />
        )}
      </div>
    </MotionConfig>
  );
}
