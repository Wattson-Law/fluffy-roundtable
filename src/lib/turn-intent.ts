import type { Speaker } from "@/types";

// Reopening this table restores the exchange; its cues are never used as a reader profile.
export type Need =
  | "article"
  | "comments"
  | "weigh"
  | "fear"
  | "obstacle"
  | "encourage"
  | "act"
  | "rehearse"
  | "listen"
  | "quiet"
  | "summary"
  | "ack";
type Barrier = "asking" | "ride" | "budget" | "time" | "other";
/** 情绪是一等字段：负面爆点驱动「结伙护短三拍接力」，而不是防御性客服腔。 */
export type TurnEmotion =
  | "angry"
  | "hurt"
  | "betrayed"
  | "heartbreak"
  | "anxious"
  | "playful"
  | "happy"
  | "neutral";
const negativeEmotions: ReadonlySet<TurnEmotion> = new Set([
  "angry",
  "hurt",
  "betrayed",
  "heartbreak",
  "anxious",
]);
export const isNegativeEmotion = (e?: TurnEmotion): boolean => !!e && negativeEmotions.has(e);
// 经过线索：起因、具体动作或他人行为的细节。命中即视为「已经讲了经过」。
const storyCues =
  /因为|由于|原因|经过|过程|当众|当着|甩锅|背锅|改需求|原样|告状|打小报告|背后|回个嗯|回个哦|只回|发一大段|敷衍|冷淡|不回消息|他自己|她自己|老板自己|领导自己|先是|然后|结果他|结果她|事情是|开会时|项目里|同事把|朋友把|对象把|导航|定位|打电话|找不到|送外卖|跑单|客户|他就说我|她说我|误会|争执/;
/** 读者是否已讲具体经过（长句叙述或带起因/细节线索）；false 即「只抛了委屈结果」。 */
export function toldTheStory(text: string): boolean {
  return storyCues.test(text) || text.replace(/[\p{P}\p{Z}\s]/gu, "").length >= 30;
}
// 先认最具体的爆点，再认泛情绪；日常高频词优先，避免把普通倾诉误判成爆点。
const betrayedCue =
  /背刺|背叛|出卖|告状|打小报告|背后说|原样告诉|塑料(?:姐妹|闺蜜|朋友|友情)|坑了我|被.{0,4}坑/;
const heartbreakCue =
  /不爱我|不爱了|敷衍|只回|回个嗯|回个哦|冷暴力|冷淡|分手|吵架|太作|是不是太傻|心里没我/;
const angryCue =
  /被.{0,5}骂|挨骂|被训|训了|甩锅|背锅|骂我|当众|甲方|好烦|烦死|气死|破防|崩溃|数落|怼了|挑刺|冤枉|无语|拉黑/;
// V4.1 低谷/失业/崩溃线索：只认明确的深渊词，绝不把日常「累/有点累」升级成爆点。
const hurtCue =
  /心情不好|委屈|憋屈|心里堵|不是滋味|难受|心里苦|想哭|受不了|撑不住|没有希望|没希望|丢了工作|失业|被裁|裁员|低谷/;
const anxiousCue = /焦虑|好慌|心慌|忐忑|坐立不安|心里没底|慌得/;
const happyCue = /太高兴|高兴|开心|太棒|好消息|成功了|考过|通过了|录取|报喜/;
const playfulCue = /哈哈|嘿嘿|嘻嘻|开玩笑|逗你|蠢事|笑死|好玩|有意思/;
export function detectEmotion(text: string): TurnEmotion {
  if (betrayedCue.test(text)) return "betrayed";
  if (heartbreakCue.test(text)) return "heartbreak";
  if (angryCue.test(text)) return "angry";
  if (hurtCue.test(text)) return "hurt";
  if (anxiousCue.test(text)) return "anxious";
  if (happyCue.test(text)) return "happy";
  if (playfulCue.test(text)) return "playful";
  return "neutral";
}
export type TurnContext = {
  need: Need;
  willing?: "yes" | "no" | "undecided";
  barrier?: Barrier;
  askedWhy?: boolean;
  emotion?: TurnEmotion;
};
export type ReadingOfTurn = {
  next: TurnContext;
  named?: Speaker;
  term?: string;
  uncertain: boolean;
  emotion: TurnEmotion;
};
// New display names first, then every familiar alias readers already type.
const voiceAliases = [
  "糯糯",
  "呼噜猫",
  "猫猫",
  "橘猫",
  "圆咕",
  "考据猫头鹰",
  "猫头鹰",
  "摇摇",
  "护短柴犬",
  "柴犬",
  "狗狗",
  "看山",
  "刘看山",
] as const;
const voiceName = voiceAliases.join("|");
const vocative = new RegExp(
  `(?:^|[，,。！!？?、：:；;\\s]|我想听|可以请|让|请|想让)(?:一下)?(${voiceName})(?=$|[，,。：:！!？?、\\s]|来|你|能|可以|陪|帮|先|说|讲|给|听)`,
);
const voices: Record<string, Speaker> = {
  糯糯: "purr_cat",
  猫猫: "purr_cat",
  呼噜猫: "purr_cat",
  橘猫: "purr_cat",
  圆咕: "owl",
  猫头鹰: "owl",
  考据猫头鹰: "owl",
  摇摇: "shiba",
  柴犬: "shiba",
  护短柴犬: "shiba",
  狗狗: "shiba",
  看山: "kanshan",
  刘看山: "kanshan",
};
const stop =
  /不想聊|不聊了|先不聊|到这[里儿]?吧|到这里就好|想静静|想自己待|晚安|先睡了|不用继续|想安静/;
const unsure = /不知道|不太清楚|说不[清上]|我也不清楚|讲不清|没想明白/;
const fear =
  /[害有点很挺]怕|我怕|就是怕|^怕|担心|心里[没打]|心里.{0,3}打鼓|紧张|不敢|发怵|犯怵|没底/;
const yes =
  /(?:我(?:还是|其实|真的|已经|挺|很|也|就是)?|决定|是)想(?:去|做|试|学|报名|应聘|参加|换)|我愿意|决定(?:去|试|参加)|不是不想去/;
const no = /(?:不想|不愿意|决定不)(?:去|做|试|学|报名|参加)|不去了/;
const undecided = /还没(?:想好|选好|决定)|拿不定|犹豫|不知道要不要/;
// Natural-language controls use the same sharing boundary as the button. A negated switch keeps the current table.
const clauses = (text: string) =>
  text
    .split(/[，,。！？!?；;\n]/)
    .map((p) => p.trim())
    .filter(Boolean);
function affirmative(part: string, action: RegExp): boolean {
  return Array.from(part.matchAll(action)).some(
    (m) => !/(?:别|不(?:想|要|用|必|打算|是))(?:急着|再|先)?$/.test(part.slice(0, m.index)),
  );
}
function withdrawClause(part: string): boolean {
  return (
    /(?:别|不要|不用)(?:再)?(?:带(?:上)?(?:文章|原文|这段)|(?:把|将)?(?:文章|原文|原句|这段)(?:文字|原文)?(?:再)?(?:发|给|带|分享|交给))|(?:文章|原文|原句|这段)(?:先)?(?:别|不要|不用)(?:再)?(?:发|分享|带)/.test(
      part,
    ) || affirmative(part, /(?:撤下|撤回|拿掉)(?:这段|原句|原文)/g)
  );
}
export const endsWithWithdrawal = (text: string) => withdrawClause(clauses(text).at(-1) ?? "");
export function leavesReading(text: string): boolean {
  return clauses(text).some(
    (part) =>
      withdrawClause(part) ||
      /(?:别|不(?:想)?)(?:再)?(?:谈|聊|说)(?:这[篇段个]|文章)|(?:这[篇段个](?:文章|话题)?|文章)(?:先|暂时|就)?不(?:再)?(?:谈|聊|说)/.test(
        part,
      ) ||
      affirmative(
        part,
        /换(?:一个|一件|个|件)?(?:话题|话茬|事)|(?:说说|聊聊|谈谈|说|聊|谈)(?:点|些|一点)?别的|另外一件事/g,
      ),
  );
}
const correction = /(?:^|[，,。；;])\s*(?:不是|不对|我不怕|别猜)/;
/** Only the affirmative half of a reader's explicit correction, never an animal's guess. */
const namedFear =
  /^(?:其实|是|我|真(?:正)?|主要|更|只是|有点|最)*(?:害怕|怕|担心|顾虑的是)(.{2,45})$/;
function correctionParts(text: string) {
  return text
    .split(/[，,。！!？?；;]|而是/)
    .map((v) => v.trim())
    .filter(Boolean);
}
export function correctedConcern(text: string): string | undefined {
  if (!correction.test(text)) return;
  for (const clause of correctionParts(text).slice(1).reverse()) {
    const detail = clause.match(namedFear)?.[1];
    if (detail && !/不是|别猜|不怕|其实不/.test(detail)) return detail;
  }
}
/** Project just an unambiguous correction. Extra requests and the on-device transcript stay intact. */
export function affirmedCorrectionClause(text: string): string | undefined {
  const parts = correctionParts(text);
  if (new RegExp(`^(?:${voiceName})$`).test(parts[0] ?? "")) parts.shift();
  if (
    parts.length !== 2 ||
    !correction.test(parts[0]) ||
    !namedFear.test(parts[1]) ||
    !correctedConcern(text)
  )
    return;
  return parts[1];
}
const cues: [Need, RegExp][] = [
  [
    "listen",
    /听我(?:说|讲|吐槽)|只想被听见|只(?:是)?想(?:说说|聊聊|吐槽|有人听)|陪我坐|不用给建议|别给建议|不想要建议|别问了|别(?:再)?(?:教我|给我出主意|替我想办法)/,
  ],
  [
    "encourage",
    /打(?:打|个|点)?气|加(?:个|加|点)?油|加把劲|鼓(?:鼓|个|把)?劲|夸我(?:两句|一句|一下)|鼓励|给我(?:一点|点)?勇气|支持我|安慰|抱抱|给我个拥抱/,
  ],
  [
    "act",
    /先做(?:点)?什么|从哪[里儿]?(?:开始|下手)|第一步|下一步|小行动|怎么办|咋办|怎么(?:开口|办到|做|安排|反击)|该怎么回|有什么办法|有(?:没有|啥|什么)(?:办法|招|辙)|要忍吗|忍着吗|该不该忍|给(?:我|个|点)?.{0,3}(?:办法|建议)|想(?:个|想)?办法|帮我(?:想|排).{0,3}(?:办法|计划)/,
  ],
  ["rehearse", /陪我练|练(?:一练|一下|一句)|演练/],
  ["weigh", /分析|利弊|权衡|帮我(?:比较|理一理|捋)/],
  [
    "summary",
    /收[个一下]*尾|总结|掌控卡|理一下刚才|把(?:我们|咱们)?(?:刚才|刚刚|前面说的|这桌聊的).{0,20}(?:留(?:下)?一句|收成一句)/,
  ],
  ["comments", /评论|反方|其他人的?(?:声音|经验)|避坑|同路人/],
  [
    "article",
    /原文|证据|出处|引用|来源|核查|核对(?:.{0,12}(?:一句|那句|原句|数字|时间|说法|人名)|带[「“])|作者.{0,6}(?:说|指)|指(?:的是|什么)|什么意思|怎么理解|怎么解释|这句话/,
  ],
];
const negated =
  /(?:别(?:再|光|只)?|不(?:必|想|要|用|需要|是)(?:再|光|只)?|停止)(?:你们?|帮我|给我|替我|告诉我|跟我|我该|该|听|看|讲|说|只|继续|再|一味|急着|一直|做|分析|什么|让我)*(?:一点|点|个)?$/;
const selfAskingHow = /我(?:们)?(?:现在|接下来)?(?:应该|可以|该|要|能)?$/;
export function explicitNeed(parts: readonly string[], selfContext = false): Need | undefined {
  let chosen: Need | undefined;
  for (const piece of parts) {
    let at = -1,
      hit: Need | undefined;
    for (const [need, pattern] of cues) {
      for (const m of piece.matchAll(new RegExp(pattern, "g"))) {
        const before = piece.slice(0, m.index);
        if (m.index! < at || (need !== "listen" && negated.test(before))) continue;
        // “怎么办” asks about a situation; on its own it doesn't say who wants advice.
        // Leave that inference to the live conversation, not a list of third-person topics.
        // 但当读者本人正处在负面情绪里（或刚被骂完追问），这就是在替自己问办法，不再错挡。
        if (
          need === "act" &&
          m[0].startsWith("怎么") &&
          !selfAskingHow.test(before) &&
          !selfContext
        )
          continue;
        at = m.index!;
        hit = need;
      }
    }
    if (hit) chosen = hit;
  }
  return chosen;
}
function barrierIn(parts: string[]): Barrier | undefined {
  let barrier: Barrier | undefined;
  for (const p of parts) {
    // Don't preserve the example that the reader has just explicitly denied.
    if (/^(?:不是(?:怕|担心|因为)?|不怕|我不怕|我不担心)/.test(p)) continue;
    if (/末班|没[有]?车|赶不[上到].{0,5}车|怎么回家|回家.{0,4}(?:车|交通)/.test(p))
      barrier = "ride";
    else if (
      /(?:不敢|不好意思|怕|想).{0,3}(?:再问|问第二|问两遍|开口问)|没听(?:懂|清).{0,5}(?:教|说)/.test(
        p,
      )
    )
      barrier = "asking";
    else if (/学费|负担不起|钱不够|付不起|预算不够/.test(p)) barrier = "budget";
    else if (/抽不出时间|时间不够|排不开|赶不上时间/.test(p)) barrier = "time";
    else if (/(?:我怕|害怕|担心|不敢)(?!呀|吧|啊|去[了呢吧]?$).{2,}/.test(p) && !unsure.test(p))
      barrier = "other";
  }
  return barrier;
}
export function readTurn(text: string, previous?: TurnContext): ReadingOfTurn {
  const parts = text
    .split(/[，,。.!！?？;；\n]|而是|但是|不过|其实是/)
    .map((p) => p.trim())
    .filter(Boolean);
  // A reported feeling belongs to its speaker, not to the reader. Explicit requests in other
  // clauses can still select a response, but do not carry the reader's previous obstacle over.
  const aboutSomeoneElse =
    /(?:朋友|同事|室友|家人|他|她)(?:说[他她]?|最近|有点|很|也|在|有些)*(?:怕|担心|紧张|焦虑)|替[他她]问|不是我[，,。 ]*是/.test(
      text,
    );
  const newProject =
    /我(?:最近|又|还|现在)?想(?:学|报名|参加|应聘|换)(?!不)[^，,。！？?；;]{2,}/.test(text);
  const fresh =
    leavesReading(text) ||
    /说回文章/.test(text) ||
    aboutSomeoneElse ||
    newProject ||
    previous?.need === "quiet";
  const prior = fresh ? undefined : previous;
  let willing = prior?.willing;
  for (const p of parts) {
    if (p.includes("不是不想")) willing = "yes";
    else if (no.test(p)) willing = "no";
    else if (yes.test(p)) willing = "yes";
    else if (undecided.test(p)) willing = "undecided";
  }
  const term = text.match(/[‘“「『《]([^’”」』》]{1,60})[’”」』》]/)?.[1];
  const named = voices[text.match(vocative)?.[1] ?? ""];
  const detected = detectEmotion(text);
  const priorEmotion = prior?.emotion;
  // 读者本人正处在负面情绪里（或刚被骂完追问办法）时，“怎么办”是在替自己问，不再被错挡。
  const selfContext =
    isNegativeEmotion(detected) || (isNegativeEmotion(priorEmotion) && !aboutSomeoneElse);
  let need = explicitNeed(parts, selfContext);
  const lastClause = parts.at(-1) ?? "";
  const continuingElsewhere =
    parts.slice(0, -1).some((p) => stop.test(p) && leavesReading(p)) &&
    /(?:想|继续|可以|来)(?:聊|说|谈|问)|聊聊|说说|谈谈/.test(lastClause);
  if (
    stop.test(lastClause) ||
    /^(?:我(?:今晚|今天|现在)?|(?:今晚|今天|现在)我?)?(?:想睡了|要睡了|要去睡了|准备睡了|去睡觉了)[呀啊啦吧~～]*$/u.test(
      lastClause,
    )
  )
    need = "quiet";
  const uncertain = unsure.test(text) && !undecided.test(text);
  const corrected = correction.test(text);
  const specified = aboutSomeoneElse
    ? undefined
    : (barrierIn(parts) ?? (correctedConcern(text) ? "other" : undefined));
  let barrier = specified ?? (corrected ? undefined : prior?.barrier);
  let askedWhy = !corrected && !!prior?.askedWhy;
  if (!need) {
    const accept =
      /^(?:嗯嗯|嗯|好啊|好呀|好的|行啊|可以|好|行|那就试试|试试)[啊呀吧了\s，,。！!]*(?:试试|来吧|试一下)?[。！!]?$/u.test(
        text,
      );
    if (stop.test(text) && !continuingElsewhere) need = "quiet";
    else if (aboutSomeoneElse) need = "ack";
    else if (accept && prior?.need === "obstacle" && prior.barrier === "asking") need = "rehearse";
    else if (
      accept &&
      prior?.barrier &&
      ["ride", "budget", "time"].includes(prior.barrier) &&
      (prior.need === "encourage" || prior.need === "obstacle")
    )
      need = "act";
    else if (uncertain) need = "listen";
    else if (specified || (barrier && fear.test(text))) need = "obstacle";
    else if (fear.test(text) && !/不(?:再)?(?:害怕|怕|担心|紧张)/.test(text))
      need = askedWhy ? "listen" : "fear";
    else if (/只想|累|拿不定|纠结|犹豫|不想去|吐槽|难过|心烦/.test(text)) need = "listen";
    else need = "ack";
  }
  if (need === "article" || need === "comments" || need === "quiet" || aboutSomeoneElse) {
    barrier = undefined;
    willing = undefined;
    askedWhy = false;
  }
  // 情绪跟随读者本人：追问办法/继续倾诉时沿用上一轮的爆点，换话题或问文章则归零。
  let emotion: TurnEmotion = detected;
  if (
    emotion === "neutral" &&
    !fresh &&
    !aboutSomeoneElse &&
    isNegativeEmotion(priorEmotion) &&
    (need === "act" || need === "listen" || need === "ack")
  )
    emotion = priorEmotion!;
  if (need === "article" || need === "comments" || need === "quiet" || aboutSomeoneElse)
    emotion = "neutral";
  // 负面爆点即使没有显式诉求，也按「想被听见」接住，绝不落到敷衍的 ack。
  if (isNegativeEmotion(emotion) && need === "ack") need = "listen";
  return {
    next: { need, willing, barrier, askedWhy: need === "fear" || askedWhy, emotion },
    named,
    term,
    uncertain,
    emotion,
  };
}
