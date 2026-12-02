import { allCompanionPickTopics } from "./companion-picks";
import snapshot from "../data/live-hot-snapshot.json";
import { answersFor as editorialAnswers, hotQuestions as editorialTopics, readingItems as editorialItems, searchReading as searchEditorial, makeReadingRound } from "./reading-samples";
import type { HotItem, ReadingTrailItem, ZhihuItem } from "@/types";

const topics = snapshot.topics;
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
export function catalogRound(context: ReadingTrailItem[]) {
  const target = context.at(-1);
  if (!target) return;
  const topic = [...topics, ...allCompanionPickTopics()].find(t => t.answers.some(a => a.url === target.url));
  const own = topic?.answers.find(a => a.url === target.url), other = topic?.answers.find(a => a.url !== target.url);
  if (!topic || !own || !other) return;
  const quote = own.contentText.split(/(?<=[。！？])|\n/u)[0].slice(0,120);
  return makeReadingRound({ mode: "topic_digest", title: topic.title, quote,
    opening: `刚才读到${own.author}的回答，你想从哪一句聊起？`, evidence: `这是${own.author}在原回答里的说法，我们一起看看前后文。`,
    dog: `同一题里还有${other.author}的回答。我把原文放在桌边，可以对着读。`, close: "要不要把今天想留的话夹进手账？",
    takeaway: "同一道题，可以从不同的回答读起。", action: "再读另一位作者的一段，找出两个人关注的不同之处。",
    catBadgeTheme: "compass_orange", catBadgeName: "陪你翻书的橘猫" },target,other,context.length);
}
