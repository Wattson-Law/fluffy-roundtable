"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Feather, Tag, X } from "lucide-react";
import type { DiaryDay, JournalEntry, PassageBookmark, ReadingTrailItem } from "@/types";
import { buildDiarySummary } from "@/lib/diary-summary";
import { bookmarkKey } from "@/lib/bookmarks";
import {
  getDiaryDays,
  localDateKey,
  saveDiaryDay,
  STORE_EVENT,
  upsertTodayDiary,
} from "@/lib/storage";
import { stickerArt } from "@/lib/art";
import { DiaryCardPreview } from "./DiaryCardPreview";
const moods = ["有点慌", "被哄好了", "原来如此", "明天试试", "想先歇会"];
const stamps = [
  {
    pet: "purr_cat",
    img: "nuonuo_listen",
    name: "糯糯 · 爪印",
    note: "不用着急回答，先在这页歇一会儿。",
  },
  {
    pet: "shiba",
    img: "yaoyao_cheer",
    name: "摇摇 · 小红花",
    note: "哪怕只迈出一小步，也值得记下来。",
  },
  { pet: "owl", img: "yuangu_offer", name: "圆咕 · 书签注", note: "把还没想通的那句留给明天。" },
] as const;
const shift = (key: string, n: number) => {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localDateKey(d);
};
export function DiaryWorkspace({
  history,
  entries,
  onClose,
  onLocate,
  children,
}: {
  history: ReadingTrailItem[];
  entries: JournalEntry[];
  onClose: () => void;
  onLocate: (m: PassageBookmark) => void;
  children: ReactNode;
}) {
  const today = localDateKey(),
    [date, setDate] = useState(today),
    [days, setDays] = useState(getDiaryDays);
  const [custom, setCustom] = useState<string | null>(null);
  useEffect(() => {
    const sync = () => setDays(getDiaryDays());
    window.addEventListener(STORE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(STORE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const day = useMemo<DiaryDay>(
    () => days.find((d) => d.date === date) ?? { date, updatedAt: 0 },
    [days, date],
  );
  const summary = useMemo(() => buildDiarySummary(day, history, entries), [day, history, entries]);
  const reads = summary.readTitles;
  const clips = [
    ...new Map(
      [
        ...(day.clips ?? []),
        ...entries
          .filter((e) => localDateKey(new Date(e.createdAt)) === date)
          .flatMap((e) => (e.bookmark ? [e.bookmark] : [])),
      ].map((m) => [bookmarkKey(m), m]),
    ).values(),
  ];
  const display = day.quote
    ? day
    : { ...day, quote: clips.at(-1)?.excerpt, sourceTitle: clips.at(-1)?.title };
  const tags = day.emotionTags ?? [];
  function patch(update: Partial<DiaryDay>) {
    if (date === localDateKey()) upsertTodayDiary(update);
    else saveDiaryDay({ ...day, ...update, updatedAt: Date.now() });
  }
  function toggle(tag: string) {
    patch({ emotionTags: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag] });
  }
  const selected = new Date(`${date}T12:00:00`),
    start = shift(date, -((selected.getDay() + 6) % 7));
  return (
    <div className="diary-workspace">
      <header className="diary-head">
        <h2>
          <img src={stickerArt("nuonuo_wave")} alt="" />
          糯糯手账
        </h2>
        <div className="date-tools">
          <div>
            <button aria-label="前一天" onClick={() => setDate(shift(date, -1))}>
              <ChevronLeft size={17} />
            </button>
            <b>
              {selected.toLocaleDateString("zh-CN", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
              {date === today && " · 今日"}
            </b>
            <button
              aria-label="后一天"
              disabled={date >= today}
              onClick={() => setDate(shift(date, 1))}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <div className="mood-week">
            {Array.from("一二三四五六日", (label, i) => {
              const d = shift(start, i);
              return (
                <button
                  key={d}
                  aria-label={d}
                  aria-pressed={date === d}
                  disabled={d > today}
                  data-written={days.some((x) => x.date === d)}
                  onClick={() => setDate(d)}
                >
                  <i />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <button aria-label="关闭手账" className="icon-b" onClick={onClose}>
          <X size={18} />
        </button>
      </header>
      <div className="diary-grid">
        <div className="diary-page">
          {reads.length > 0 && <section>
            <h3><BookOpen />今天读到</h3>
            {reads.map((title) => <p className="diary-read" key={title} title={title}>{title}</p>)}
          </section>}
          <section>
            <h3>今日摘句</h3>
            {clips.map((m) => (
              <button className="diary-clip" key={bookmarkKey(m)} onClick={() => onLocate(m)}>
                <q>{m.excerpt}</q>
                <small title={m.title}><span>—— {m.title}</span> ↗</small>
              </button>
            ))}
            {day.quote && !clips.some((m) => m.excerpt === day.quote) && (
              <blockquote>{day.quote}</blockquote>
            )}
            {!clips.length && !day.quote && (
              <p className="muted">今天哪句话让你停了一下？划选后点「摘进手账」。</p>
            )}
          </section>
          <section>
            <h3>
              <Tag />
              今日心情
            </h3>
            <div className="mood-chips">
              {[...new Set([...moods, ...tags])].map((t) => (
                <button key={t} aria-pressed={tags.includes(t)} onClick={() => toggle(t)}>
                  #{t}
                </button>
              ))}
              {custom === null ? (
                <button onClick={() => setCustom("")}>＋ 自定义</button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const t = custom.trim().replace(/^#+/, "");
                    if (t && !tags.includes(t)) toggle(t);
                    setCustom(null);
                  }}
                >
                  <input
                    autoFocus
                    value={custom}
                    maxLength={12}
                    aria-label="自定义情绪"
                    onChange={(e) => setCustom(e.target.value)}
                  />
                  <button>添加</button>
                </form>
              )}
            </div>
          </section>
          <section>
            <h3>
              <Feather />
              <label htmlFor="diary-reflection">随手一句</label>
            </h3>
            <textarea
              id="diary-reflection"
              key={date}
              defaultValue={day.reflection}
              maxLength={300}
              placeholder="想到什么就写什么…"
              onChange={(e) => patch({ reflection: e.target.value })}
            />
          </section>
          <section>
            <h3>今日小结</h3>
            <p className="day-summary">{summary.headline}</p>
          </section>
          <section>
            <h3>伙伴爪印</h3>
            <div className="stamp-row">
              {stamps.map((s) => (
                <div key={s.pet} title={summary.petNotes.find((n) => n.speaker === s.pet)?.text ?? s.note}>
                  <img src={stickerArt(s.img)} alt="" />
                  <b>{s.name}</b>
                </div>
              ))}
            </div>
          </section>
          {children}
        </div>
        <DiaryCardPreview key={date} day={display} summary={summary} />
      </div>
    </div>
  );
}
