/**
 * 规则兜底圆桌引擎（施工蓝图 §5.3「模型异常或超时自动降级，保证 Demo 永不白屏」）
 *
 * 不依赖 LLM，仅用真实 API 返回的文本特征 + VoteUpCount/AuthorityLevel 生成四小只台词。
 * 所有引文一律从原文逐字抽取，与 LLM 路径共用同一套防幻觉校验。
 */
import "server-only";
import { selectComment } from "./companion";
import { computeRadar, detectLeadGen, locateSentence } from "./llm";
import type {
  ControlCard,
  CuratedSource,
  DialogueLine,
  FollowUpQuestion,
  RoundtableMode,
  ZhihuItem,
} from "@/types";

const EVIDENCE_RE = [
  /\d+\s*(k|K|万|元|个月|年|周|天|小时)/,
  /\d+\s*%|百分之\d+/,
  /(数据|统计|报告|调研|论文|白皮书|公开)/,
  /\d{4}\s*年/,
];
const ANXIETY_RE = [
  /(焦虑|崩溃|绝望|熬不住|撑不下去|睡不着|石沉大海)/,
  /(淘汰|被优化|裁员|35岁|中年危机|没机会|太难了)/,
  /(劝退|别来沾边|趁早放弃|没救了)/,
];
const START_RE = [
  /(本人|我是|我的背景|本科|硕士|博士|专业是|科班|非科班|转行前)/,
  /(第\s*\d+\s*个月|花了\s*\d+|用了\s*\d+\s*(个月|周|年))/,
  /(踩(的)?坑|走过的弯路|浪费(了)?时间)/,
];

const CN = ["零", "一", "两", "三", "四", "五"];

/** 对单篇已读帖给出一句「它为什么没在回答你」，并附原文证据 */
function judge(it: ZhihuItem): { verdict: string; span: string | null; reason: string } {
  const txt = `${it.title}。${it.contentText}`;
  const lead = detectLeadGen(txt);
  if (lead.length) {
    return {
      verdict: "它结尾留了钩子，要的是你报名，不是你想清楚。",
      span: locateSentence(txt, LEAD_SENT),
      reason: `检出${lead.join("、")}`,
    };
  }
  const hasEvi = EVIDENCE_RE.some((r) => r.test(txt));
  const anx = ANXIETY_RE.some((r) => r.test(txt));
  if (anx && !hasEvi) {
    return {
      verdict: "它讲的是情绪，那份难受是真的，但它没告诉任何人接下来怎么走。",
      span: locateSentence(txt, ANXIETY_RE),
      reason: "情绪共鸣为主，未给可落地路径",
    };
  }
  if (!hasEvi) {
    return {
      verdict: "我在这段摘录里没找到可以单独核对的数字，暂时把它当成作者的看法。",
      span: locateSentence(txt, [/。/]),
      reason: "缺少可核验的数据支撑",
    };
  }
  if (!START_RE.some((r) => r.test(txt))) {
    return {
      verdict: "它没交代自己的起点，拿它的进度当你的起跑线并不公平。",
      span: locateSentence(txt, EVIDENCE_RE),
      reason: "未披露作者背景与前提条件",
    };
  }
  return {
    verdict: "这篇和你的处境贴得比较近，可以留着细看。",
    span: locateSentence(txt, START_RE),
    reason: "交代了起点与耗时",
  };
}

const LEAD_SENT = [
  /私信/,
  /扣\s*1/,
  /加\s*(我)?\s*(V|vx|微信)/i,
  /公众号/,
  /(训练营|特训班|集训营)/,
  /(领取|领|送).{0,6}(资料|路线图|全套|课程)/,
  /(知识星球|付费咨询)/,
];

function titleCue(trail: ZhihuItem[]): string {
  const title = (trail.at(-1)?.title ?? "").trim().replace(/\s+/g, " ").replace(/[？?！!。，,、\s]+$/u, "");
  const cue = Array.from(title).slice(0, 18).join("").trimEnd();
  // A quoted headline must not turn the cat's welcome into advice or a put-down.
  return /不过|但是|你可以|建议你|应该先|你应该|你最好|你得先|你必须|不妨先|试着去|写得烂|写得差|毫无价值|没有价值|垃圾回答|质量差|剩下的都没问题|其他都没问题/.test(cue) ? "" : cue;
}

/** 规则生成四小只台词 */
export function buildFallbackDialogues(
  trail: ZhihuItem[],
  ext: ZhihuItem[],
  mode: RoundtableMode,
): DialogueLine[] {
  const n = trail.length;
  const cue = titleCue(trail);
  const lines: DialogueLine[] = [];

  /* 1. 呼噜猫：只接住情绪，零建议 */
  lines.push({
    speaker: "purr_cat",
    mood: "warm",
    text:
      mode === "anti_anxiety"
        ? `刚陪你翻完这${CN[n] ?? n}篇，满屏都是催着人往前赶的声音。先喘口气吧，椅子给你暖着，心里发紧也没关系。`
        : mode === "decision_debate"
          ? `${cue ? `你刚才在「${cue}」这${CN[n] ?? n}篇之间来回看，我都跟着读了。` : `你刚才翻过的那${CN[n] ?? n}篇，我都跟着看了。`}两边都有让你放不下的地方，一时拿不定主意很正常。`
          : `你刚才那${CN[n] ?? n}篇我都跟着翻完了${cue ? `，尤其是「${cue}」` : ""}。有哪一句轻轻碰到了你，我都愿意坐这儿听。`,
  });

  /* 2. 猫头鹰：拆解原文，带逐字引用 */
  const judged = trail.map((t) => ({ it: t, j: judge(t) }));
  const worst = judged.find((x) => x.j.span) ?? judged[0];
  if (worst) {
    const idx = trail.indexOf(worst.it);
    const span = worst.j.span;
    const excerpt =
      span && (worst.it.contentText.includes(span) || worst.it.title.includes(span))
        ? span
        : worst.it.contentText.trim().slice(0, 110) || worst.it.title;
    lines.push({
      speaker: "owl",
      mood: "glasses",
      text:
        mode === "topic_digest"
          ? `呼噜猫先听着，我帮你把这几篇的原句摊开对了一遍。${worst.j.verdict}把作者的原话和情绪分开看，心里会稳当很多。`
          : `别怪自己看晕了，我把原句逐条对了一遍：不是你没看懂，是它们没在回答你的问题。${worst.j.verdict}`,
      quoteRef: excerpt
        ? {
            sourceTag: `READ_${idx}`,
            excerpt,
            reason: worst.j.reason,
            sourceTitle: worst.it.title,
            sourceAuthor: worst.it.author,
            sourceUrl: worst.it.url,
          }
        : undefined,
    });
  }

  /* 2.5 站外客观坐标 */
  const e0 = ext[0];
  if (e0?.contentText) {
    const span = locateSentence(e0.contentText, EVIDENCE_RE) ?? e0.contentText.slice(0, 90);
    lines.push({
      speaker: "owl",
      mood: "glasses",
      text: `顺手给你放一个站外的坐标在桌边，省得一直被帖子里的情绪牵着走。它不催你乐观，只帮你把参照系摆稳。`,
      quoteRef: {
        sourceTag: "EXT_0",
        excerpt: span,
        reason: "站外客观对照",
        sourceTitle: e0.title,
        sourceAuthor: e0.author,
        sourceUrl: e0.url,
      },
    });
  }

  /* 3. 柴犬炸毛护短（插嘴） */
  const leadCount = judged.filter(
    (x) => detectLeadGen(`${x.it.title}${x.it.contentText}`).length,
  ).length;
  const ventCount = judged.filter((x) => x.j.reason.includes("情绪")).length;
  const roast: string[] = [];
  if (leadCount) roast.push("有的绕半天是为了卖课");
  if (ventCount) roast.push("有的光顾着喊难");
  const comment = selectComment(trail);
  const source = comment && trail[comment.index];
  lines.push({
    speaker: "shiba",
    mood: comment || roast.length ? "angry_protect" : "calm",
    text: comment
      ? comment.contrast
        ? `${roast.length ? `听完我就替你抱不平，${roast.join("，")}——` : "等等，"}我也去评论区蹲了一条不一样的声音，把原话端上来给你作伴；这是一种亲身经历，不算所有人的结论。`
        : `我在评论区还翻到一条读者的补充，一起摆上桌给你多看一眼；这是读者自己的经历，不算作者的定论。`
      : roast.length
        ? `好家伙，${roast.join("，")}，怪不得把你看累了！我刚探头翻了一圈，这轮已读原帖没有返回可核对的精选评论，我不替别人硬编；这就去外面给你刨真走过路的人。`
        : `别光闷头看这一边呀。我刚探头看了一圈，这轮已读原帖没有返回可核对的精选评论，我不替别人硬编；另外帮你找来的回答我单独摆在下面。`,
    ...(comment && source ? { quoteRef: {
      sourceTag: `READ_${comment.index}`,
      sourceTitle: source.title,
      sourceUrl: source.url,
      excerpt: comment.excerpt,
      reason: "原帖精选评论",
    } } : {}),
  });
  /* 3.5 呼噜猫按住柴犬，保留圆桌互动感 */
  lines.push({
    speaker: "purr_cat",
    mood: "happy",
    text: `好啦好啦，护短护得尾巴都要翘起来了～快把你刚刨出来的东西端上来给人家看看。`,
  });

  return lines;
}

/** 柴犬端出的真实好帖：从二次检索候选池挑，严格排除已读 */
export function pickCuratedSources(
  fresh: ZhihuItem[],
  trail: ZhihuItem[],
  topicHint: string,
): CuratedSource[] {
  const readUrls = new Set(trail.map((t) => t.url));
  const readIds = new Set(trail.map((t) => t.id));
  const tokens = topicHint
    .replace(/[，。！？、,.!?·\/]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  return fresh
    .filter((f) => !readUrls.has(f.url) && !readIds.has(f.id) && f.contentText.length > 60)
    .map((f) => {
      const txt = `${f.title}。${f.contentText}`;
      const lead = detectLeadGen(txt).length;
      const evi = EVIDENCE_RE.filter((r) => r.test(txt)).length;
      const start = START_RE.some((r) => r.test(txt));
      const action = /(先|建议|做法是|第一步|跑通|整理|试试)/.test(txt);
      const rel = tokens.filter((t) => txt.includes(t)).length;
      const score =
        (lead ? -40 : 0) +
        evi * 6 +
        (start ? 10 : 0) +
        (action ? 6 : 0) +
        rel * 2 +
        f.authoritylevel * 3 +
        Math.min(8, Math.log10(Math.max(1, f.voteUpCount)) * 3);
      const why = [
        start ? "交代了自己的起点、耗时和踩过的坑" : "",
        evi >= 2 ? "给的是可核验的数字，不是感想" : "",
        f.comments.length ? "评论区有真实反馈可对照" : "",
        !start && !evi && action ? "直接讲了怎么做" : "",
      ]
        .filter(Boolean)
        .join("；");
      const excerpt =
        locateSentence(f.contentText, START_RE) ??
        locateSentence(f.contentText, EVIDENCE_RE) ??
        f.contentText.slice(0, 120);
      return { f, score, why: why || "和你的处境更贴近", excerpt };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ f, why, excerpt }) => ({
      title: f.title,
      author: f.author,
      url: f.url,
      voteUpCount: f.voteUpCount,
      authoritylevel: f.authoritylevel,
      excerpt,
      why,
    }));
}

export function buildShibaDeliver(sources: CuratedSource[], searchWord: string): DialogueLine {
  return {
    speaker: "shiba",
    mood: "happy",
    text: sources.length
      ? `我换着「${searchWord}」又去翻了一圈，替你挑出这${CN[sources.length] ?? sources.length}篇。每篇为什么值得多看两眼我都写好了，想看直接点原帖。`
      : `我换关键词帮你在外面转了一圈，暂时没碰到真正贴你处境的同路人，宁可留空也不给你硬凑。`,
  };
}

export function buildKanshanClose(count: number, mode: RoundtableMode): DialogueLine {
  const n = CN[count] ?? String(count);
  const base =
    count > 0 ? `上面这${n}篇离你今晚的处境更近一些，慢慢看也就十来分钟。` : `今晚的线索先替你理到这儿，剩下的不用急着一次想完。`;
  const tail =
    mode === "decision_debate" ? "不用逼自己今晚就定终身，先把下面这张小卡带在手边。" : "茶还温着，看完随时回来敲窗，我们四个都在。";
  return { speaker: "kanshan", mood: "calm", text: `${base}${tail}` };
}

/** 决策类追问（§3.2 模式 2） */
export function buildFollowUp(mode: RoundtableMode): FollowUpQuestion | undefined {
  if (mode !== "decision_debate") return undefined;
  return {
    prompt: "在往下聊之前，先帮我确认一件事：你现在更看重哪一边？",
    choices: [
      { id: "short_term", label: "一年内的现金流与确定性" },
      { id: "long_term", label: "三年后的复利与成长空间" },
    ],
  };
}

const THEME_BY_TOPIC: { re: RegExp; theme: ControlCard["catBadgeTheme"]; name: string }[] = [
  { re: /(AI|大模型|算法|编程|代码|芯片|技术)/i, theme: "cyber_gpu", name: "头顶显卡的赛博布偶猫" },
  {
    re: /(工作|职业|转行|跳槽|考编|offer|薪资|秋招)/i,
    theme: "compass_orange",
    name: "背着指南针的橘猫侦探",
  },
  { re: /(恋爱|感情|分手|婚姻|家人|关系)/, theme: "cocoa_ragdoll", name: "围着毛围巾的可可布偶" },
];

export function buildControlCard(
  trail: ZhihuItem[],
  sources: CuratedSource[],
  mode: RoundtableMode,
  topicHint: string,
): ControlCard {
  const blob = `${topicHint} ${trail.map((t) => t.title).join(" ")}`;
  const m = THEME_BY_TOPIC.find((t) => t.re.test(blob));
  const theme = m?.theme ?? "goggles_calico";
  const name = m?.name ?? "戴着吃瓜护目镜的三花猫";

  const takeaway =
    mode === "anti_anxiety"
      ? "刚才心里发乱，是因为这几篇本来就没在回答你此刻的处境——不是你不够努力，也不是你没看懂。"
      : mode === "decision_debate"
        ? "两边高赞吵得热火朝天，其实只是各人手里的前提不同；先守住你自己在意的那条底线，再往下选。"
        : "热闹底下往往是立场不同，不是事实打架；把时间线摊平，心里就亮堂大半了。";

  const action = sources.length
    ? "今晚只做一件小事：挑上面第 1 篇慢慢读完，只记下作者的「起点和耗时」，不用急着背结论。"
    : "今晚只做一件小事：把你最卡住的那句话写成一行小字，明天照着它去找同路人，不去刷泛泛的大词。";

  return {
    oneLineTakeaway: takeaway,
    microAction: action,
    catBadgeTheme: theme,
    catBadgeName: name,
  };
}

export { computeRadar };
