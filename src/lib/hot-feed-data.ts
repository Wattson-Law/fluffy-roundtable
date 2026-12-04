import { allCompanionPickTopics } from "./companion-picks.ts";
import snapshot from "../data/live-hot-snapshot.json" with { type: "json" };
import { answersFor as editorialAnswers, hotQuestions as editorialTopics, readingItems as editorialItems, searchReading as searchEditorial, makeReadingRound } from "./reading-samples.ts";
import type { CatBadgeTheme, HotItem, ReadingTrailItem, ZhihuItem } from "@/types";
import commentaries from "../data/reading-commentaries.json" with { type: "json" };

const topics = snapshot.topics;
/** Honest label for a bundled snapshot: the Beijing-time day it was actually synced, e.g. 「12月2日实采快照」. */
export function snapshotDayLabel(syncedAt: string | undefined): string {
  const t = Date.parse(syncedAt ?? "");
  if (!Number.isFinite(t)) return "实采快照";
  const d = new Date(t + 8 * 3_600_000);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日实采快照`;
}
export const hotSnapshotLabel = snapshotDayLabel((snapshot as { syncedAt?: string }).syncedAt);
export const hotQuestions: HotItem[] = topics.map(({answers: _answers, ...topic}) => topic);
// Existing editorial question and sample permalinks remain valid, but never masquerade as Zhihu results.
export const knownTopics = [...hotQuestions, ...editorialTopics];
export const readingItems: ZhihuItem[] = [...editorialItems, ...topics.flatMap(t => t.answers)];
export const answersFor = (title: string): ZhihuItem[] => topics.find(t => t.title === title)?.answers ?? editorialAnswers(title);
export function searchReading(term: string): ZhihuItem[] {
  const words = term.trim().toLocaleLowerCase().split(/\s+/);
  return [...searchEditorial(term), ...topics.flatMap(t => t.answers.filter(a => {
    const text = [t.title, t.summary, a.author, a.authorBadge, a.contentText].join(" ").toLocaleLowerCase();
    return words.every(word => text.includes(word));
  }))];
}

/** Ground the offline discussion in the actual answer and one other voice on the SAME question. */
type RoundAnswer = { title: string; url: string; author: string; contentText: string; authoritylevel: number; voteUpCount: number };
type RoundTopic = { id: string; title: string; answers: RoundAnswer[] };
type Commentary = {
  purr_cat: string; owl: string; shiba: string; kanshan: string;
  actionTitle: string; actionLine: string; catBadgeTheme: CatBadgeTheme; catBadgeName: string;
};
const commentaryById = commentaries.topics as Record<string, Commentary>;
const normalizeTitle = (t: string) => t.replace(/\s+/g, "");
// 规范化标题索引：未来重同步导致 id 变化但标题不变时，仍能命中已创作的书评。
const commentaryByTitle = new Map<string, Commentary>(
  [...topics, ...allCompanionPickTopics()].flatMap((t) => {
    const c = commentaryById[t.id];
    return c ? [[normalizeTitle(t.title), c] as const] : [];
  }),
);
const firstSentence = (text: string, cap: number) => text.split(/(?<=[。！？])|\n/u)[0].slice(0, cap);
/** 同题里挑最高赞的另一位答主，作为摇摇带出的多视角来源。 */
function siblingOf(topic: RoundTopic, own: RoundAnswer): RoundAnswer | undefined {
  const others = topic.answers.filter((a) => a.url !== own.url);
  if (!others.length) return undefined;
  return others.reduce((best, a) => ((a.voteUpCount || 0) > (best.voteUpCount || 0) ? a : best));
}
/** 原文摘录优先尊重读者划选的 bookmarkQuote，否则取所读回答的真实首句。 */
function excerptFor(own: RoundAnswer, target: ReadingTrailItem): string {
  const picked = (target as ReadingTrailItem & { bookmarkQuote?: string }).bookmarkQuote;
  if (typeof picked === "string" && picked.trim() && own.contentText.includes(picked)) return picked.slice(0, 160);
  return firstSentence(own.contentText, 120);
}
/** 兜底：未来同步了新题还没进书评库时，基于真实标题/摘录/第二答生成有态度的拟人锐评，绝不吐机械模板。 */
function fallbackSheet(topic: RoundTopic, own: RoundAnswer, other: RoundAnswer, quote: string) {
  const hook = quote.slice(0, 38);
  const otherHook = firstSentence(other.contentText, 32);
  return {
    mode: "topic_digest" as const, title: topic.title, quote,
    opening: `「${hook}」——读到这句我就坐直了：这题吵的不是热搜上的热闹，是咱们普通人自己的得失。`,
    evidence: `我把「${hook}」夹在这儿批注：${own.author}给的是结论，可结论背后谁得利、谁买单，得摊开算才作数。`,
    dog: `我先站普通人这边！同题里${other.author}那句「${otherHook}」是另一副算盘，两相对着看，谁在替谁说话就清楚了。`,
    close: `这题最有意思的分歧，就藏在「${hook}」和「${otherHook}」之间。你更信哪一本账？`,
    takeaway: "同一道题，两本账，先分清谁在替谁说话。",
    action: "把两位答主各自的前提写一行，看看他们到底在替谁算账。",
    catBadgeTheme: "compass_orange" as const, catBadgeName: "陪你翻书的橘猫",
  };
}
/** 按 topic.id（或规范化标题）取四宠锐评，组装成与 sampleRound 完全同构的圆桌结果。 */
export function catalogRoundFor(topic: RoundTopic, own: RoundAnswer, other: ZhihuItem, target: ReadingTrailItem, count: number) {
  const c = commentaryById[topic.id] ?? commentaryByTitle.get(normalizeTitle(topic.title));
  const quote = excerptFor(own, target);
  const sheet = c
    ? {
        mode: "topic_digest" as const, title: topic.title, quote,
        opening: c.purr_cat, evidence: c.owl, dog: c.shiba, close: c.kanshan,
        takeaway: c.actionTitle, action: c.actionLine,
        catBadgeTheme: c.catBadgeTheme, catBadgeName: c.catBadgeName,
      }
    : fallbackSheet(topic, own, other, quote);
  return makeReadingRound(sheet, target, other, count);
}
export function catalogRound(context: ReadingTrailItem[], localOpening = false) {
  const target = context.at(-1);
  if (!target) return;
  const topic = [...topics, ...allCompanionPickTopics()].find((t) => t.answers.some((a) => a.url === target.url));
  const own = topic?.answers.find((a) => a.url === target.url);
  const other = topic && own && siblingOf(topic, own);
  if (topic && own && other) return catalogRoundFor(topic, own, other as unknown as ZhihuItem, target, context.length);
  if (!localOpening) return;
  // A fresh live answer may not be in the snapshot. Use its actual text and link,
  // never an invented second source or a network request to fill the opening.
  const quote = firstSentence(target.contentText, 100);
  return makeReadingRound({ mode: "topic_digest", title: target.title, quote,
    opening: `我在《${target.title}》这儿停了一下。`, evidence: `我夹了${target.author}的原话，先听听这句话本来是怎么说的。`,
    dog: "我想听另一种经历。不过手边只有这篇，先别把一位答主当成所有人。", close: "你要是读出了别的意思，现在就能插话。",
    takeaway: "一个回答是一种视角。", action: "记下一个还想问作者的问题。", catBadgeTheme: "compass_orange", catBadgeName: "窗边读友" }, target, target, context.length);
}
