/**
 * 糯糯手账的本地小结：零模型调用，只把当天存下来的碎片收成几句温热的中文。
 */
import type { DiaryDay, JournalEntry, ReadingTrailItem, Speaker } from "@/types";

export type DiaryTag = { tag: string; count: number };
export type DiaryPetNote = { speaker: Speaker; stamp: string; text: string };

export type DiarySummary = {
  headline: string;
  lines: string[];
  topTags: DiaryTag[];
  petNotes: DiaryPetNote[];
  readingCount: number;
  readTitles: string[];
};

function dayKeyOf(timestamp: number): string {
  const d = new Date(timestamp);
  if (!Number.isFinite(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 把 2026-12-01 变成“12月1日”，给卡片日期徽章和标题复用。 */
export function diaryDateLabel(date: string): string {
  const [, , month, day] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) ?? [];
  if (!month || !day) return date;
  return `${Number(month)}月${Number(day)}日`;
}

function warmStampText(note: string | undefined, speaker: Speaker): string {
  if (note?.trim()) return note.trim();
  return speaker === "kanshan"
    ? "看山把这一页轻轻夹进了手账。"
    : "这一枚印章是伙伴悄悄替你盖上的。";
}

export function buildDiarySummary(
  day: DiaryDay,
  history: ReadingTrailItem[] = [],
  journal: JournalEntry[] = [],
): DiarySummary {
  const sameDay = (at: number) => dayKeyOf(at) === day.date;
  const entries = journal.filter((entry) => sameDay(entry.createdAt));
  const titles = new Map<string, string>();
  for (const row of history) {
    if (!sameDay(row.readAt)) continue;
    const title = row.title.trim().replace(/\s+/gu, " ");
    const key = title.normalize("NFKC").toLowerCase();
    if (key && !titles.has(key)) titles.set(key, title);
  }
  const readTitles = [...titles.values()];
  const readingCount = readTitles.length || Math.max(0, day.readingCount ?? 0);

  const counts = new Map<string, number>();
  const collect = (tags: string[] | undefined) => {
    for (const tag of tags ?? []) {
      const clean = tag.trim();
      if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  };
  collect(day.emotionTags);
  for (const entry of entries) collect(entry.emotionTags);
  const topTags = [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh-CN"))
    .slice(0, 6);

  const notes: DiaryPetNote[] = [];
  const seen = new Set<string>();
  const addStamp = (
    stamp: { speaker: Speaker; label: string; note: string } | undefined,
  ) => {
    if (!stamp) return;
    const key = `${stamp.speaker}:${stamp.label}:${stamp.note}`;
    if (seen.has(key)) return;
    seen.add(key);
    notes.push({
      speaker: stamp.speaker,
      stamp: stamp.label,
      text: warmStampText(stamp.note, stamp.speaker),
    });
  };
  addStamp(day.petStamp);
  for (const entry of entries) addStamp(entry.petStamp);

  const dateLabel = diaryDateLabel(day.date);
  const headline = topTags[0]
    ? `${dateLabel} · 今天是「${topTags[0].tag}」的一天`
    : readingCount
      ? `${dateLabel} · 翻过 ${readingCount} 篇`
      : `${dateLabel} · 在窗边坐了一会儿`;

  const lines: string[] = [];
  const quote = day.quote?.trim();
  if (quote)
    lines.push(
      day.sourceTitle?.trim()
        ? `「${quote}」—— ${day.sourceTitle.trim()}`
        : `「${quote}」`,
    );
  const reflection = day.reflection?.trim();
  if (reflection) lines.push(`你写下：${reflection}`);
  if (topTags.length)
    lines.push(`今天认领的心情：${topTags.map((t) => `${t.tag} ×${t.count}`).join("、")}`);
  if (readingCount)
    lines.push(`今天翻过 ${readingCount} 篇。读多少不算成绩，读进去的才算。`);
  if (!lines.length) lines.push("今天没有留下句子，也没有关系；坐一会儿也算数。");

  return {
    readTitles,
    headline,
    lines,
    topTags,
    petNotes: notes.slice(0, 4),
    readingCount,
  };
}