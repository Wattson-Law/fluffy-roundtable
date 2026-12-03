import type { Speaker } from "@/types";
import type { PetPacket } from "./pet-dialogue.ts";
import { asksReadingFact } from "./table-reading.ts";
import {
  correctedConcern,
  leavesReading,
  isNegativeEmotion,
  readTurn,
  type Need,
  type TurnContext,
  type TurnEmotion,
} from "./turn-intent.ts";

export type Floor = "reader" | "support" | "discuss";
const supportNeeds: ReadonlySet<Need> = new Set(["listen", "encourage", "fear", "obstacle"]);
const lead: Partial<Record<Need, Speaker>> = {
  listen: "purr_cat",
  fear: "purr_cat",
  encourage: "shiba",
  rehearse: "shiba",
  act: "shiba",
  weigh: "owl",
  summary: "kanshan",
};
export const asksBack = (s: string) => /[？?]|(?:吗|么|要不要|愿不愿意)[呀啊呢。！!\s]*$/.test(s);

/** Same short, consented packet on the client and server. The previous pet never sets the reader’s intention. */
export function planPetTurn(p: PetPacket) {
  let context: TurnContext | undefined,
    named: Speaker | undefined,
    text = "",
    currentIdx = p.turns.length - 1;
  p.turns.forEach((turn, i) => {
    if (turn.speaker === "user") {
      text = turn.text;
      currentIdx = i;
      const latest = readTurn(text, context);
      context = latest.next;
      named = latest.named;
    }
  });
  const fact = asksReadingFact(text, !!p.reading);
  const need: Need = fact ? "article" : (context?.need ?? "ack");
  const emotion: TurnEmotion = context?.emotion ?? "neutral";
  // 结伙护短三拍接力：只在读者本人负面爆点、且不是核对原文时触发，单次请求多宠接话。
  const drama = !fact && p.mode === "reader" && isNegativeEmotion(emotion);
  const last = p.turns.at(-1)!;
  const waiting = last.speaker !== "user" && asksBack(last.text);
  const floor: Floor =
    fact ||
    need === "quiet" ||
    need === "summary" ||
    (waiting && (need === "fear" || need === "obstacle"))
      ? "reader"
      : supportNeeds.has(need)
        ? "support"
        : "discuss";
  // 接力轮不锁死单一说话人（除非读者点名），让摇摇→糯糯→圆咕/看山自然接话。
  const assigned: Speaker | undefined =
    p.mode === "reader" ? (drama ? named : (named ?? (fact ? "owl" : lead[need]))) : undefined;
  // 圆桌共读锐评：读者带着文章直接打字讨论（非事实核查、非负面倾诉、非换人补话、未点名、非陪伴），
  // 由两只不同小动物对着桌上原句亮观点、搭腔或轻微唱反调。是否真正递出原句仍以 materialForTurn 的授权为准。
  const coRead =
    !fact && !drama && p.mode === "reader" && !!p.reading && !assigned && floor === "discuss" &&
    (asksToUsePassage(text) || commentsOnReading(text, p.reading) || continuesReading(p, currentIdx, text));
  // V4.0 常态七嘴八舌圆桌：没有文章、不是负面爆点、不是共读、未点名的热闹讨论/现实摩擦求助，
  // 由 2～3 只不同小动物既撑腰又清醒指出问题地接力。科普/历史第三人称不在其列。
  const roundtable =
    !fact && !drama && !coRead && p.mode === "reader" && floor === "discuss" && !assigned &&
    isLivelyRoundtableCue(text);
  return {
    fact,
    need,
    floor,
    emotion,
    drama,
    coRead,
    roundtable,
    assigned,
    excluded: p.mode === "handoff" ? last.speaker : undefined,
  };
}
export type PetTurnPlan = ReturnType<typeof planPetTurn>;

// Merely mentioning a page (or having pinned it earlier) is not asking to use it for support.
function asksToUsePassage(text: string): boolean {
  let use = false;
  const cue =
    /(?:引用|借用|用|借|照着|根据|结合|围绕|聊聊?|讨论|解释|分析|说说|看看)(?:一下|刚才的|桌上的)?(?:[这那](?:段|篇|句)(?:话|文字|原文|原句)?|原文|原句|选段)/g;
  // Require a request to the pet, not “我昨天用这段原文做了张卡”. If it is ambiguous, omit it.
  const request =
    /^(?:(?:糯糯|呼噜猫|猫猫|橘猫|圆咕|猫头鹰|考据猫头鹰|摇摇|柴犬|狗狗|护短柴犬|看山|刘看山)\s*)?(?:我想请|我想让|我想|想|还想|我们|一起|继续|希望|麻烦|可不可以|可以|能不能|能否|能|请|你们|你|帮我|试着|还是|就|再|先|也|直接|\s)*$/;
  for (const clause of text.split(/[，,。！？!?；;\n]|但是|不过|而是/)) {
    const part = clause.trim();
    if (/算了|只想(?:吐槽|有人听|被听见)|先不看|不用原文/.test(part)) use = false;
    for (const m of part.matchAll(cue)) {
      const before = part.slice(0, m.index);
      if (/(?:别|不用|不要|不必|不想|不需要|不)(?:再|去|特意)?$/.test(before)) use = false;
      else if (request.test(before)) use = true;
    }
  }
  return use;
}

// Match whole words, not arbitrary pairs of Chinese characters (e.g. 的人).
const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
const filler = /^(?:一个|一个人|什么|这个|那个|这些|那些|自己|今天|昨天|明天|现在|时候|觉得|就是|可以|我们|他们|不是|还是|没有|但是|因为|如果|然后|所以|怎么|已经|一下|那边|这里|那里)$/;
// 买菜/购物/做饭/睡觉/晚安/家务/过去式用原文/个人私事排除项：共读判定与连续追问共用同一条隐私红线。
const readingExclusion =
  /(?:我觉得|我看|确实).{0,6}(?:我(?:该|要|得|应该)|我家|我妈|我爸)|买菜|购物清单|买东西|做饭|拖地|洗澡|刷牙|倒垃圾|遛狗|喂猫|洗衣|洗碗|扫地|打扫|睡觉|睡了|晚安|下班|取快递|不(?:想|用|要)看|别用|不聊|先不看|(?:昨天|之前|以前|上次|曾经|刚才).{0,16}(?:用|借|拿|引用|摘)|(?:用|拿|借).{0,12}(?:原文|这段|原句).{0,10}(?:做了|写了|存了)/u;
function commentsOnReading(text: string, reading: NonNullable<PetPacket["reading"]>) {
  if (leavesReading(text) || readingExclusion.test(text)) return false;
  if (/我觉得|我看(?:来|是|这)|确实|短视|剧本|资本|作者|答主|说得对|不太同意|怎么看|站哪边|离谱|扎心|有道理/u.test(text)) return true;
  const source = `${reading.title} ${reading.excerpt}`;
  const words = Array.from(segmenter.segment(text));
  return words.some(({ segment, isWordLike }, i) => {
    if (!isWordLike) return false;
    // ICU sometimes splits names like 横店 into two single Han words.
    const next = words[i + 1]?.segment ?? "";
    const term = /^[\p{Script=Han}]$/u.test(segment) && /^[\p{Script=Han}]$/u.test(next) &&
      !/[的了过着是有不我你他她也很在都这那与和吗呢吧啊]/u.test(segment + next) ? segment + next : segment;
    return term.length >= 2 && !filler.test(term) && source.includes(term);
  });
}

// V4.0 共读连续追问：第一轮已就原文开聊后，第二轮的延续性判断/追问（这事说到底…／那以后岂不是…／
// 现在不火了吗，为什么）仍属同一场共读，不掉线。复用 commentsOnReading 的同一条排除正则守住隐私红线。
const readingContinuation =
  /这事|这不|说到底|归根结底|问题在于|关键是|那岂不是|那以后|也就是说|怪不得|难怪|不火|凉了|还能|为什么|凭啥|真的吗|其实|主要是|本质上/u;
function continuesReading(p: PetPacket, currentIndex: number, text: string): boolean {
  if (!p.reading || leavesReading(text) || readingExclusion.test(text)) return false;
  if (!readingContinuation.test(text)) return false;
  const reading = p.reading;
  return p.turns
    .slice(0, currentIndex)
    .some((t) => t.speaker === "user" && (asksToUsePassage(t.text) || commentsOnReading(t.text, reading)));
}

// V4.0 常态七嘴八舌圆桌的正向热闹信号：现实决断/摩擦求助、带他人摩擦的具体经过、群聊点全体。
const roundtableDecision =
  /拉黑|投诉|举报|差评|离职|辞职|跳槽|分手|绝交|翻脸|摊牌|拒绝|回怼|还嘴|吵架|赔钱|扣钱|维权|报警|申诉|找客服|找站长|怎么回|咋回|该不该|能不能|可以.{0,6}吗|要不要|值不值得|划不划算|合不合适|算不算|吃亏|忍不忍|咋办|怎么办/;
const roundtableFriction =
  /(?:他|她|客户|老板|领导|同事|室友|邻居|房东|商家|客服|平台).{0,10}(?:说我|骂|怼|怪|甩|推|刁难|发火|翻脸|挂电话|不理|冷嘲|阴阳|扣|罚|投诉|不给)/;
const roundtableGroup = /你们(?:觉得|怎么|都|来说|评评)|大家(?:觉得|怎么|说说)|帮我评评理|都说说/;
// 科普/历史第三人称（古代人一天吃两顿饭那类）不是读者本人的热闹求助，排除以免误伤单气泡契约。
const roundtableExclude = /古代人|古人|历史上|科幻|电影里/;
function isLivelyRoundtableCue(text: string): boolean {
  if (roundtableExclude.test(text)) return false;
  return roundtableDecision.test(text) || roundtableFriction.test(text) || roundtableGroup.test(text);
}

/** Minimise this particular model call, not the reader's local transcript or their grant. */
export function materialForTurn(p: PetPacket, plan = planPetTurn(p)): PetPacket {
  // After the reader corrects a guess, do not supply the old pet's question as fresh context.
  const stale = new Set<number>();
  p.turns.forEach((t, i) => {
    if (t.speaker === "user" && correctedConcern(t.text)) {
      for (let j = i - 1; j >= 0 && p.turns[j].speaker !== "user"; j--) stale.add(j);
    }
  });
  if (stale.size) p = { ...p, turns: p.turns.filter((_, i) => !stale.has(i)) };
  const current = p.turns.length - (p.mode === "handoff" ? 2 : 1);
  const currentText = p.turns[current].text;
  // A pin is permission, not a reason to disclose it. Only this request can supply the reason.
  if (plan.need !== "quiet" && (plan.fact || asksToUsePassage(currentText) ||
      (p.reading && plan.floor === "discuss" && !plan.drama && !plan.excluded && commentsOnReading(currentText, p.reading)) ||
      (p.reading && !plan.fact && !plan.drama && !plan.assigned && plan.floor === "discuss" && !plan.excluded &&
        continuesReading(p, current, currentText)))) return p;
  // Remove the entire earlier article exchange: its answer can itself contain the verbatim source.
  // Keep ordinary conversation and the actual first pet of this handoff unchanged.
  let omitGroup = false;
  const turns = p.turns.filter((t, i) => {
    if (i >= current) return true;
    if (t.speaker === "user") {
      const need = readTurn(t.text).next.need;
      omitGroup =
        asksReadingFact(t.text, !!p.reading) ||
        need === "article" ||
        need === "comments" ||
        asksToUsePassage(t.text) ||
        (!!p.reading && commentsOnReading(t.text, p.reading));
    }
    return !omitGroup;
  });
  return { mode: p.mode, turns };
}

// A backstop for obvious assignments during support, not a general semantic judge.
export function prescribesTask(text: string): boolean {
  return /(?:建议你|你不妨|不如先|你可以先|你应该先|你得先|试着先|要不先)(?:去|做|找|写|列|练|查|试|读|看|把|从|定|挑|问|整理|准备|规划)|(?:第一步[，,：:是]|给你(?:列|定)(?:个|一个)?计划)/.test(
    text,
  );
}
const words = (s: string) => s.replace(/[\p{P}\p{Z}\s]/gu, "");
export function addsToTable(text: string, previous: string, floor: Floor): boolean {
  const line = words(text);
  if (!line || line === words(previous)) return false;
  return floor !== "support" || (!asksBack(text) && !prescribesTask(text));
}
