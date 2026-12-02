import type { Speaker } from "@/types";
import picksSnapshot from "../data/companion-picks-snapshot.json" with { type: "json" };
import hotSnapshot from "../data/live-hot-snapshot.json" with { type: "json" };
import { isNegativeEmotion, type TurnEmotion } from "./turn-intent.ts";

/**
 * 看山「知乎相关帖子推荐」的真实数据池与精准匹配。
 *
 * 数据来自 zhihu-cli 同步的真实高赞问答快照（零外链图），本模块只做纯函数匹配：
 * 不依赖任何模型或服务端代码，静态 Pages 公开包可以安全引用。
 * 物理缺省原则：匹配不到就返回空数组，绝不硬推。
 */

export type CompanionPickRef = {
  id: string;
  title: string;
  summary: string;
  answerCount: number;
  totalVotes?: number;
  url?: string;
};

export type CompanionPickAnswer = {
  id: string;
  title: string;
  url: string;
  author: string;
  authorBadge: string;
  contentText: string;
  authoritylevel: number;
  voteUpCount: number;
  commentCount: number;
  comments: string[];
};

export type CompanionPickTopic = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  summary: string;
  themes?: string[];
  keywords?: string[];
  answers: CompanionPickAnswer[];
};

const pickTopics = picksSnapshot.topics as CompanionPickTopic[];
const hotTopics = hotSnapshot.topics as CompanionPickTopic[];

/** 四大陪伴场景的精选真实话题（8 篇，同题多回答，可直接点开阅读）。 */
export const allCompanionPickTopics = (): CompanionPickTopic[] => pickTopics;

/** 按 id 取出完整可阅读话题；精选池优先，今日热榜池兜底。查不到返回 undefined。 */
export function findCompanionPickTopic(id: string): CompanionPickTopic | undefined {
  return pickTopics.find((t) => t.id === id) ?? hotTopics.find((t) => t.id === id);
}

const totalVotesOf = (t: CompanionPickTopic) =>
  t.answers.reduce((sum, a) => sum + (a.voteUpCount || 0), 0);

const refOf = (t: CompanionPickTopic): CompanionPickRef => ({
  id: t.id,
  title: t.title,
  summary: t.summary,
  answerCount: t.answers.length,
  totalVotes: totalVotesOf(t),
  url: t.url,
});

type PickTheme = "boss_scolded" | "betrayed" | "partner_cold" | "anxious_burnout";
const themeByEmotion: Partial<Record<TurnEmotion, PickTheme>> = {
  betrayed: "betrayed",
  heartbreak: "partner_cold",
  anxious: "anxious_burnout",
};
// angry / hurt 是泛情绪：靠最近用户话语里的具体线索定位场景。
const themeCues: [PickTheme, RegExp][] = [
  ["boss_scolded", /老板|领导|甲方|被骂|挨骂|被训|训了|甩锅|背锅|骂我|当众|职场|上班/],
  ["betrayed", /背刺|背叛|告状|小报告|出卖|塑料|坑了我/],
  ["partner_cold", /对象|男朋友|女朋友|恋爱|冷淡|敷衍|回消息|吵架|冷战|分手|不回/],
  ["anxious_burnout", /焦虑|内耗|压力|迷茫|失眠|心情不好|耗着/],
];

/** 结构上兼容 companion.Turn 与 PetPacket 的 turns，只读用户话语。 */
export type PickTurn = { speaker: "user" | Speaker; text: string };

// 热榜标题里的通用 glue 词：命中它们不算聊到了这个话题。
const hotStop = new Set([
  "怎么", "什么", "如何", "看待", "是否", "真的", "网友", "问题", "回答", "大家",
  "到底", "消息", "相关", "说法", "究竟", "多少", "全面", "可靠", "承诺", "回应",
  "道歉", "时候", "几乎", "进入", "时代", "提供", "标准", "最高", "传统", "做法",
  "真实性", "一事", "整改", "业务", "挽回", "用户", "市场", "份额", "订单", "效率",
  "花钱", "烧钱", "占比", "稳居", "跌出", "科研", "城市", "全球", "中国", "网传",
  "供给", "大幅", "收缩", "失业", "演员",
]);
/** 用户最新话语与热榜标题的最长公共词块（≥2 字且非 glue 词）即为命中。 */
function hotGramScore(title: string, text: string): number {
  let best = 0;
  for (let len = Math.min(6, title.length); len >= 2; len--) {
    for (let i = 0; i + len <= title.length; i++) {
      const gram = title.slice(i, i + len);
      if (hotStop.has(gram) || !/[\p{L}\p{N}]/u.test(gram)) continue;
      if (text.includes(gram)) best = Math.max(best, len);
    }
  }
  return best;
}

/**
 * 按用户最新话语关键词 + 情绪精准匹配 1～2 篇真实知乎帖子：
 * - 负面爆点：情绪直接定场景（betrayed/heartbreak/anxious），angry/hurt 靠最近上下文线索；
 *   场景内按关键词命中打分，追问轮（如「有什么办法吗」）沿用最近上下文。
 * - 排除当前正在读的同一篇文章。
 * - 纯日常闲聊且无关键词命中：返回 []（物理缺省，不硬推）。
 * - 热榜关键词补充：没匹配到陪伴场景时，用户明确聊到今日热榜话题才递 1 篇。
 */
export function recommendPicksForTurn(
  turns: readonly PickTurn[],
  emotion: TurnEmotion,
  currentReadingTitle?: string,
): CompanionPickRef[] {
  const userTexts = turns.filter((t) => t.speaker === "user").map((t) => t.text);
  const latest = userTexts.at(-1) ?? "";
  if (!latest.trim()) return [];
  const earlier = userTexts.slice(-4, -1);
  const context = [latest, ...earlier].join(" ");
  const readingTitle = currentReadingTitle?.trim();
  const notReading = (t: CompanionPickTopic) => !readingTitle || t.title !== readingTitle;

  if (isNegativeEmotion(emotion)) {
    const gate = themeByEmotion[emotion] ?? themeCues.find(([, re]) => re.test(context))?.[0];
    const candidates = gate ? pickTopics.filter((t) => t.themes?.includes(gate)) : pickTopics;
    const scored = candidates
      .filter(notReading)
      .map((t) => {
        const kws = t.keywords ?? [];
        const latestHits = kws.filter((k) => latest.includes(k)).length;
        const earlierHits = kws.filter((k) => earlier.some((txt) => txt.includes(k))).length;
        const themeBonus = gate && t.themes?.includes(gate) ? 2 : 0;
        return { t, score: latestHits * 3 + earlierHits + themeBonus, latestHits };
      })
      .filter((x) => (gate ? x.score > 0 : x.latestHits > 0));
    scored.sort((a, b) => b.score - a.score || totalVotesOf(b.t) - totalVotesOf(a.t));
    if (scored.length) return scored.slice(0, 2).map((x) => refOf(x.t));
  }

  const hot = hotTopics
    .filter(notReading)
    .map((t) => ({ t, score: hotGramScore(t.title, latest) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || totalVotesOf(b.t) - totalVotesOf(a.t));
  return hot.length ? [refOf(hot[0].t)] : [];
}
