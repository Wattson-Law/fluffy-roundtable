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
  // V4.1 失业/低谷/崩溃倾诉也归精神内耗·职场低谷场景，精准递真实高赞帖。
  [
    "anxious_burnout",
    /焦虑|内耗|压力|迷茫|失眠|心情不好|耗着|失业|裁员|被裁|丢了工作|没工作|没有希望|没希望|受不了|撑不住|低谷|崩溃/,
  ],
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
  // V3.6 跨话题泛词噪声：聊京东外卖提到「信任/定价」绝不因此误推转转回收 RTX5090。
  "信任", "争议", "定价", "平台", "商业", "竞争", "成本", "态度", "还能", "能力",
  "影响", "逻辑", "方式", "情况", "事情", "东西", "地方", "感觉", "其实", "确实", "怎么看",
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

// ---------------------------------------------------------------------------
// 共读轮干货摘要：把该话题最高赞的真实知乎回答提炼成紧凑干货，供 coRead 讨论注入。
// 纯函数、只读快照，公开静态包可安全引用；fact 证据轮绝不调用，原句证据边界不受影响。
// ---------------------------------------------------------------------------

/** 手工提炼自快照真实高赞回答的干货（保留关键事实/做法/数据），按标题线索命中。 */
const curatedReadingDigests: [RegExp, string][] = [
  [
    /避风塘/,
    "正宗避风塘的酥香大头是炸蒜酥和面包糠，不是味精：蒜蓉分两次下锅做金银蒜，一半温油炸到金黄管酥香，一半生蒜起锅前拌入管辛鲜，再配豆豉、指天椒猛火快炒；面包糠吸油增酥，批发四五块一斤，比味精便宜一半。一盘炒蟹蒜要250克起步，一斤蒜只出三两蒜酥，这才是真成本。味精是谷氨酸钠，熔点232℃，没淀粉没蛋白、不参与美拉德反应，170～200℃油锅里只会失水结块发苦沉底，物理上炸不成金沙；120℃以上久炸转成焦谷氨酸钠，只是没了鲜味，试验里115℃加热三小时仅0.014%转化，且焦谷氨酸钠本身无毒。馆子顶多出锅前抖一点味精或鸡粉提鲜，省掉慢炒蒜油的工夫；营销号把这克调料说成整盘味精炸的，是为挂小黄车卖零添加料。分辨看颗粒：真蒜酥有纤维感、蒜香冲鼻，廉价版靠蒜香粉，配料表味精排第一。",
  ],
  [
    /DeepSeek|昇腾/,
    "DeepSeek开源的是DeepInfer在华为昇腾上的生产级推理代码，系统优化了算子、通信、内存与调度，把英伟达平台磨熟的工程能力成体系搬过去。高赞答主摊开的硬账：同样98.44K输入、97.2%缓存命中下，昇腾950DT单卡解码吞吐7409 t/s，英伟达对照平台17840 t/s；单流输出137.9对238.9 t/s，首字时延P50 277对205ms；每卡每小时折算收入17.6对47.5美元。普通用户体感不大，都远超阅读速度；但企业要追平100块英伟达的吞吐，理论上要约241块昇腾。梁文锋坦承约四颗顶一颗、落后两年；制裁下企业捏鼻子买，软件重写成本结构后四换一未必商业不可行。关键看国产卡能否持续进化、自己盈利造血，AI产业本质是Token制造业。",
  ],
  [
    /黄渤|横店/,
    "黄渤的没戏拍和横店的没戏拍是两回事：一个是选择，一个是命运。他这个级别每周仍有好几个本子递上来，推掉的片约占九成以上，含八位数片酬电影和天价综艺——活儿有的是，值得干的没有，这是头部特权不是行业常态。横店剧组供给收缩是真的：寒冬不是没钱，是不敢投，片方只敢做两头，大IP大明星保底或小成本赌爆款，中成本类型片正规军全被砍，底层演员和群演首当其冲。群演账：2000人次按135元10小时算纯劳务27～40万，落地45～80万；AI生成电影级不超20万，不输出表演的背景板群演已开始被替代。另一派高赞认为内娱脱离群众、资本自娱自乐，观众认可的片子拿不到资源，烂本子糊弄观众才卖不动。",
  ],
  [
    /RTX\s*5090|转转/,
    "转转是58同城嫡系，2015年由58二手频道孵化，卖流量卖线索、审核让位成交的老毛病一路延续。5090风波两阶段：博主上门回收RTX 5090 D V2成片报价13500元，同期二手成交超2万、自家4090都标19938；逐帧复盘发现现场原始报价仅8888，后期配音抬到13500，官方道歉信承认配音改价，也坐实线上虚高估价引流、到货找茬压价、低收高卖赚差价的惯用套路。道歉信把压价说成行情波动没及时更新的疏忽，道歉含量几乎为零。有答主实测几乎全新5080估价9500，某鱼同期最低1万5。风波后转转停投B站广告，UP主商单转向爱回收，动摇蛋糕才道歉。卖二手先查同型号真实成交价，比完再出手。",
  ],
  [
    /大闹天宫|猴哥/,
    "这题高分两派对着干。5192赞答主站原作：吴承恩自己安排猴子道歉赎罪、旁白说它恶贯满盈，猴子也悔过取经成佛；把猴哥硬塑造成全程正义的反抗者，后期他和天庭称兄道弟就圆不回来，六耳猕猴替身这类阴谋论正是这么来的；西游整体轻松诙谐，作者更像想整点乐子。844赞答主拆理的元规则：说猴哥不占理拿的是天庭定的天条，可天条凭什么就是理？按拳头大有理的真规则，猴哥要兵刃、当齐天大圣都理直气壮；天庭答应齐天大圣却给弼马温，出尔反尔先否定了自己规矩的合法性。另有答主翻细节：玉帝本把弼马温当过渡实习岗，是御马监小吏嫉妒使坏、说风凉话挤兑走了猴子。占不占理，先看拿谁的尺子。",
  ],
  [
    /京东.*外卖|外卖.*京东/,
    "外卖是妥妥的存量红海：供给侧到配送全卷，需求只认价格，份额只能靠烧钱买，商业模式创新换不来增量。京东烧500亿份额仅5%，烧钱能力、业务搭配、品牌影响力都不如阿里美团；有答主认为这账不算亏，自伤八百杀敌一千，把美团吓回去、顺手打了广告也算赢。但另一派翻出京东新业务老底：无界零售7FRESH对标盒马没做起来，京喜拼拼号称刘强东亲自带队一年就凉，无人零售前置仓也收缩，毛病不在缺钱，在把钱花对地方的能力。还有观点：美团先搞即时零售侵入京东腹地，京东是以攻为守；500亿在血海市场根本不够立足，外卖本身不赚钱，美团靠到店业务找补。",
  ],
  [
    /科研城市|自然指数/,
    "榜单是Springer Nature旗下自然科研智讯编的自然指数，只追踪145本经科学家委员会筛选的高质量期刊，核心指标是调整后的贡献份额，说白了比的是顶尖论文产出排面。2025十强中美包揽：中国六席，北京上海南京前三，北京连续十年霸榜，广州武汉杭州在列；美国剩纽约、波士顿、旧金山湾区、巴尔的摩华盛顿。北京靠国家级平台集中布局。人口基数大、大学集中在大城市，数量自然赢；但论文份额和从0到1的原创、顶尖工具与底层范式创新是两回事，里程碑成果占比仍有大空间。另一派提醒：欧美在生物医药、成果产业化依旧优势明显，有人在英国配过两个药直呼真灵。成绩值得欣喜，单一维度不能代表全部科创实力。",
  ],
  [
    /国补/,
    "网传27年国补全面取消不准确：方向是转变形式，从补价格转为税收优惠、贷款贴息、服务类补贴和区域补贴。背景是上游成本顶到定价端：内存存储大涨，手机平板越卖越贵，IDC数据国内手机三季度出货量降15.2%、平板降22.3%，再补价格像替涨价二次确认。国补只能去库存，治不了成本端的病；显示器率先退出就是因为面板成本波动大。当初国补把明后年需求提前拽到现在：补贴后数码销量同比涨44.8%，但约七成是提前挪的需求，自然增速仅5%上下，停补必然有观望断崖。还有商家先偷偷抬价再挂补贴，钱进了渠道口袋。买数码先记真实价位，看穿先涨后补再下手。",
  ],
];

const normalizeReadingTitle = (t: string) => t.replace(/\s+/g, "");
const cleanDigestText = (s: string) => s.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();

/** 取前几句完整话，在句界截断，绝不半句硬切；首句超长才截到上限。 */
function leadingSentences(text: string, cap: number): string {
  const clean = cleanDigestText(text);
  const sentences = clean.split(/(?<=[。！？])/u).filter((s) => s.trim());
  let out = "";
  for (const s of sentences) {
    if (out && [...(out + s)].length > cap) break;
    out += s;
    if ([...out].length >= cap) break;
  }
  if (!out) out = [...clean].slice(0, cap).join("") + "…";
  return out;
}

/**
 * 按标题查两份真实快照，把该话题最高赞的 2～3 条知乎回答提炼成 ~260～340 字干货。
 * 热榜话题用手工提炼版（保留做法/数据/安全性等关键事实）；其余池内话题做摘录式摘要。
 * 池外标题物理缺省返回 undefined，绝不硬编。仅供 coRead 讨论轮注入，fact 证据轮禁用。
 */
export function digestForReadingTitle(title: string): string | undefined {
  const t = title?.trim();
  if (!t) return undefined;
  const norm = normalizeReadingTitle(t);
  const topic =
    hotTopics.find((x) => normalizeReadingTitle(x.title) === norm) ??
    pickTopics.find((x) => normalizeReadingTitle(x.title) === norm);
  if (!topic) return undefined;
  const curated = curatedReadingDigests.find(([re]) => re.test(t))?.[1];
  if (curated) return curated;
  const top = [...topic.answers]
    .sort((a, b) => (b.voteUpCount || 0) - (a.voteUpCount || 0))
    .slice(0, 3);
  const pieces = top.map((a) => leadingSentences(a.contentText, 130)).filter(Boolean);
  let digest = pieces[0] ?? "";
  for (const p of pieces.slice(1)) {
    const next = digest + "另有答主：" + p;
    if ([...next].length > 340) break;
    digest = next;
  }
  return digest || undefined;
}
