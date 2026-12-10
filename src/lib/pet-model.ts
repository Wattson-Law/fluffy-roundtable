import type { Speaker } from "@/types";
import { isPet, type PetPacket, type PetReply } from "./pet-dialogue.ts";
import { sentenceChoices } from "./bookmarks.ts";
import { petMessages } from "./pet-personas.ts";
import { planPetTurn, materialForTurn, addsToTable, prescribesTask } from "./pet-turn-plan.ts";
import { emotionStickerFor, isValidSticker, type StickerId } from "./sticker-pack.ts";
import type { TurnEmotion } from "./turn-intent.ts";
import { recommendPicksForTurn, type CompanionPickRef } from "./companion-picks.ts";

const EMOTIONS: ReadonlySet<string> = new Set([
  "angry",
  "hurt",
  "betrayed",
  "heartbreak",
  "anxious",
  "playful",
  "happy",
  "neutral",
]);

// 校验并清洗一条接力气泡：非法角色/空文本丢弃，负面轮 cheer 贴纸丢弃，缺省按情绪补一张贴合的。
function cleanDramaItem(
  item: unknown,
  fallback: TurnEmotion,
  excluded?: Speaker | "user",
): PetReply | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;
  const speaker = o.speaker;
  if (!isPet(speaker) || speaker === excluded) return null;
  const raw = typeof o.text === "string" ? o.text.trim() : "";
  if (!raw || raw.length > 240) return null;
  const ending = detachedSignOff[speaker];
  const text = ending ? raw.replace(ending, "$1") : raw;
  if (!text) return null;
  const emotion = EMOTIONS.has(o.emotion as string) ? (o.emotion as TurnEmotion) : fallback;
  let sticker = isValidSticker(o.sticker) ? (o.sticker as StickerId) : undefined;
  if (sticker?.endsWith("_cheer")) sticker = undefined;
  if (!sticker) sticker = emotionStickerFor(speaker, emotion)?.id;
  return { speaker, text, emotion, ...(sticker ? { sticker } : {}) };
}

// 共读贴纸走轻松/好奇/机智档；护短拍桌、心疼递纸、打盹留给情绪轮，共读里丢弃。
const CO_READ_STICKER_MOODS = /_(?:curious|listen|cheer|wave|offer|smirk|note)$/;
// 共读锐评接力：清洗一条观点气泡。与负面轮不同，这里不强制补情绪贴纸，保留模型给出的合法装饰即可。
function cleanCoReadItem(item: unknown): PetReply | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;
  const speaker = o.speaker;
  if (!isPet(speaker)) return null;
  const raw = typeof o.text === "string" ? o.text.trim() : "";
  if (!raw || raw.length > 240) return null;
  const ending = detachedSignOff[speaker];
  const text = ending ? raw.replace(ending, "$1") : raw;
  if (!text) return null;
  let sticker = isValidSticker(o.sticker) ? (o.sticker as StickerId) : undefined;
  // 聊美食科技观点误配愤怒拍桌时自动纠偏成好奇凑近，绝不让共读冒出护短拍桌。
  if (sticker === "yaoyao_fierce") sticker = "yaoyao_curious";
  else if (sticker && !CO_READ_STICKER_MOODS.test(sticker)) sticker = undefined;
  const emotion = EMOTIONS.has(o.emotion as string) ? (o.emotion as TurnEmotion) : undefined;
  return { speaker, text, ...(sticker ? { sticker } : {}), ...(emotion ? { emotion } : {}) };
}

// V4.0 常态圆桌：允许全部 24 枚正典贴纸（未知丢弃），不强制补情绪贴纸，也不做共读那种档位纠偏——
// 现实摩擦求助里糯糯心疼递纸、摇摇护短拍桌都是贴合的，原样保留。
function cleanRoundtableItem(item: unknown): PetReply | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;
  const speaker = o.speaker;
  if (!isPet(speaker)) return null;
  const raw = typeof o.text === "string" ? o.text.trim() : "";
  if (!raw || raw.length > 240) return null;
  const ending = detachedSignOff[speaker];
  const text = ending ? raw.replace(ending, "$1") : raw;
  if (!text) return null;
  const sticker = isValidSticker(o.sticker) ? (o.sticker as StickerId) : undefined;
  const emotion = EMOTIONS.has(o.emotion as string) ? (o.emotion as TurnEmotion) : undefined;
  return { speaker, text, ...(sticker ? { sticker } : {}), ...(emotion ? { emotion } : {}) };
}

// 共读 / 常态圆桌共享的多宠清洗结构：解析 replies[]，speaker 去重、最多 3 条，旧单条平滑降级；
// 依次悬空点名清理 → 空头荐帖裁剪 → 真实帖子挂载；reply 始终等于 replies[0]。无有效条目返回 null。
function parseMultiPetRelay(
  obj: { replies?: unknown; referencedPostIds?: unknown } | null,
  clean: (item: unknown) => PetReply | null,
  picks: CompanionPickRef[],
): PetReply | null {
  const items = Array.isArray(obj?.replies) ? obj.replies : [obj];
  const cleaned: PetReply[] = [];
  const seen = new Set<Speaker>();
  for (const it of items) {
    const r = clean(it);
    if (!r || seen.has(r.speaker)) continue;
    seen.add(r.speaker);
    cleaned.push(r);
    if (cleaned.length >= 3) break;
  }
  const sanitized = stripNonKanshanPickTease(sanitizeDanglingPetCue(cleaned));
  const withPicks = attachPicks(sanitized, picks, obj?.referencedPostIds);
  if (withPicks.length >= 2) {
    const first = withPicks[0];
    return {
      speaker: first.speaker,
      text: first.text,
      ...(first.sticker ? { sticker: first.sticker } : {}),
      ...(first.emotion ? { emotion: first.emotion } : {}),
      ...(first.recommendations ? { recommendations: first.recommendations } : {}),
      replies: withPicks,
    };
  }
  if (withPicks.length === 1) return withPicks[0];
  return null;
}

// 看山荐帖挂载：只信真实池子里的帖子。模型给了 referencedPostIds 就按真实 ID 过滤；
// 全是自编 ID/URL 时回落到服务端本轮的真实匹配，绝不把模型自编内容递给读者。
function attachPicks(
  replies: PetReply[],
  picks: CompanionPickRef[],
  referenced: unknown,
): PetReply[] {
  if (!picks.length || !replies.some((r) => r.speaker === "kanshan")) return replies;
  const ids = Array.isArray(referenced)
    ? referenced.filter((x): x is string => typeof x === "string")
    : [];
  const filtered = ids.length ? picks.filter((p) => ids.includes(p.id)) : [];
  const chosen = filtered.length ? filtered : picks;
  return replies.map((r) => (r.speaker === "kanshan" ? { ...r, recommendations: chosen } : r));
}

// V3.6 兜底①：点名必接话的最后一道防线。本轮没出场的伙伴绝不被悬空喊话——
// 句首呼唤缺席者（「糯糯你看…」）平滑改成对读者/同桌说；句尾追问缺席者（「，糯糯你说是不是？」）
// 裁掉悬空尾巴、保留前面完整观点并补句号。本轮已发言的伙伴被提起（「糯糯担心的没错」）原样保留，绝不误伤。
const PET_CALL_NAMES: Record<Speaker, string> = {
  purr_cat: "糯糯",
  shiba: "摇摇",
  owl: "圆咕",
  kanshan: "刘看山|看山",
};
function sanitizeDanglingPetCue(replies: PetReply[]): PetReply[] {
  const present = new Set(replies.map((r) => r.speaker));
  const absent = (Object.keys(PET_CALL_NAMES) as Speaker[]).filter((s) => !present.has(s));
  if (!absent.length) return replies;
  const names = absent.map((s) => PET_CALL_NAMES[s]).join("|");
  const lead = new RegExp(`^(?:${names})[，,\\s]*(?=你看|你瞧|你听|你说|快看|你觉不觉得)`, "u");
  const tail = new RegExp(
    `[，,。！!\\s]*(?:${names})(?:你说(?:是不是|对不对|呢)?|你觉得呢|你怎么看|咋看|快说说|倒是说说|来评评理)[？?！!。]*$`,
    "u",
  );
  return replies.map((r) => {
    let text = r.text;
    const head = text.replace(lead, "");
    if (head) text = head;
    const cut = text.replace(tail, "");
    // 绝不裁成空串：只有留下完整观点时才采纳，句尾缺句号就补上。
    if (cut && cut !== text) text = /[。！？!?…]$/.test(cut) ? cut : cut + "。";
    return text === r.text ? r : { ...r, text };
  });
}

// V3.6 兜底②：看山本轮没出场时，其他伙伴绝不替看山放空炮荐帖——
// 含「看山刚翻到…咱点开一块读」这类空头荐帖的独立句子干干净净裁掉，保留前面的正文观点。
// 看山在场时 attachPicks 照常给看山挂载真实帖子卡片，完全不受影响。
const PICK_TEASE = /看山刚翻到|看山给你找了|咱点开一块读|点下面咱一起读|点开一起读/;
function stripNonKanshanPickTease(replies: PetReply[]): PetReply[] {
  if (replies.some((r) => r.speaker === "kanshan")) return replies;
  return replies.map((r) => {
    if (!PICK_TEASE.test(r.text)) return r;
    const kept = r.text
      .split(/(?<=[。！？!?…])/u)
      .filter((s) => s && !PICK_TEASE.test(s))
      .join("");
    return kept.trim() ? { ...r, text: kept } : r;
  });
}

// Strip only a separate, trailing animal sound from ordinary chat, never a quoted source.
const detachedSignOff: Partial<Record<PetReply["speaker"], RegExp>> = {
  shiba: /(^|[。.!！?？…])\s*汪+[。.!！?？…~～]*$/u,
  owl: /(^|[。.!！?？…])\s*咕{2,}[。.!！?？…~～]*$/u,
};

// The individual test credential must never follow an article-provider URL, a client URL or a redirect.
export const PET_ENDPOINT = "https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1";
const hostedEndpoints = {
  deepseek: "https://api.deepseek.com",
  bailian: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  "token-plan": PET_ENDPOINT,
  fortytwo: "https://api.fortytwo.network/v1",
} as const;
export async function requestPetReply(
  p: PetPacket,
  config: { key: string; model: string; provider?: keyof typeof hostedEndpoints },
  signal: AbortSignal,
  send: typeof fetch = fetch,
): Promise<PetReply | null> {
  const plan = planPetTurn(p);
  const { fact, assigned, excluded, floor, drama } = plan;
  if (p.mode === "handoff" && floor === "reader") return null;
  if (fact && !p.reading) throw new Error("no_reading");
  // 本轮真实知乎帖子匹配（物理缺省：匹配不到就是空数组，证据核查轮保持纯净）。
  // 与 petMessages 的 Layer 4 注入使用同一份精简上下文，保证递进提示词与挂载完全一致。
  const mp = materialForTurn(p, plan);
  // 共读锐评接力只在原句确实被授权递出时触发，与 petMessages 的分支判定保持一致。
  const coRead = plan.coRead && !!mp.reading;
  const roundtable = plan.roundtable;
  // V4.0 采样温度分档：证据核查要稳（0.2），多宠接力要活（0.95），单宠支持/handoff 居中（0.85）。
  const lively = drama || coRead || roundtable;
  const picks = fact ? [] : recommendPicksForTurn(mp.turns, plan.emotion, p.reading?.title);
  // FortyTwo runs swarm inference (~12-28s on multi-pet turns); keep tighter timeout on direct providers.
  const timeout = AbortSignal.timeout(config.provider === "fortytwo" ? 45_000 : 22_000);
  try {
    const endpoint = config.provider ? hostedEndpoints[config.provider] : PET_ENDPOINT;
    const r = await send(endpoint + "/chat/completions", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([signal, timeout]),
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        messages: petMessages(p, plan),
        response_format: { type: "json_object" },
        ...(config.provider === "deepseek"
          ? { thinking: { type: "disabled" } }
          : config.provider === "fortytwo"
            ? {}
            : { enable_thinking: false }),
        temperature: fact ? 0.2 : lively ? 0.95 : 0.85,
        // 接力轮要装下 2～3 只的 JSON，放宽到 900 绝不截断；普通单气泡仍保持 400。
        max_tokens: lively ? 900 : 400,
      }),
    });
    if (!r.ok)
      throw new Error(
        r.status === 401 || r.status === 403
          ? "access"
          : r.status === 429 || r.status === 402
            ? "limited"
            : "upstream",
      );
    const payload = await r.json().catch(() => null);
    const content = payload?.choices?.[0]?.message?.content;
    let obj;
    try {
      obj = JSON.parse(content);
    } catch {
      const stripped = typeof content === "string"
        ? content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
        : "";
      try {
        obj = JSON.parse(stripped);
      } catch {
        throw new Error("invalid_reply");
      }
    }
    if (obj && typeof obj === "object" && "pass" in obj) {
      if (p.mode === "handoff" && obj.pass === true && Object.keys(obj).length === 1) return null;
      throw new Error("invalid_reply");
    }
    // 结伙护短三拍接力：解析 replies[]，过滤非法项、去重说话人、最多 3 条；旧格式平滑包装为单条。
    if (drama) {
      const items = Array.isArray(obj?.replies) ? obj.replies : [obj];
      const cleaned: PetReply[] = [];
      const seen = new Set<Speaker>();
      for (const it of items) {
        const r = cleanDramaItem(it, plan.emotion, excluded);
        if (!r || seen.has(r.speaker)) continue;
        seen.add(r.speaker);
        cleaned.push(r);
        if (cleaned.length >= 3) break;
      }
      const sanitized = stripNonKanshanPickTease(sanitizeDanglingPetCue(cleaned));
      const withPicks = attachPicks(sanitized, picks, obj?.referencedPostIds);
      if (withPicks.length >= 2) {
        const first = withPicks[0];
        return {
          speaker: first.speaker,
          text: first.text,
          ...(first.sticker ? { sticker: first.sticker } : {}),
          emotion: first.emotion,
          ...(first.recommendations ? { recommendations: first.recommendations } : {}),
          replies: withPicks,
        };
      }
      if (withPicks.length === 1) return withPicks[0];
      throw new Error("invalid_reply");
    }
    // 圆桌共读锐评：解析 2～3 只不同小动物的 replies[]，旧单条格式平滑兼容，reply 始终等于 replies[0]。
    if (coRead) {
      const relay = parseMultiPetRelay(obj, cleanCoReadItem, picks);
      if (relay) return relay;
      throw new Error("invalid_reply");
    }
    // V4.0 常态七嘴八舌圆桌：与共读共享多宠清洗结构，贴纸放宽到全部 24 枚正典，旧单条平滑降级。
    if (roundtable) {
      const relay = parseMultiPetRelay(obj, cleanRoundtableItem, picks);
      if (relay) return relay;
      throw new Error("invalid_reply");
    }
    const speaker: unknown = obj?.speaker;
    if (
      !obj ||
      !isPet(speaker) ||
      (assigned && obj.speaker !== assigned) ||
      obj.speaker === excluded
    )
      throw new Error("invalid_reply");
    if (fact && p.reading) {
      const ev = obj.evidence,
        excerpt = p.reading.excerpt;
      // 贴纸只是装饰：未知 ID 静默丢弃，绝不让一句好好的回复失败。
      const sticker = isValidSticker(obj.sticker) ? obj.sticker : undefined;
      if (ev === null)
        return {
          speaker: obj.speaker,
          text: "桌上这段没有写清这一点，我不能替作者补。可以回到正文，点「逐句挑选」，把提到它的那句带来。",
          ...(sticker ? { sticker } : {}),
        };
      const spans = sentenceChoices(excerpt);
      const exact =
        typeof ev === "string" &&
        !!ev.trim() &&
        (ev === excerpt ||
          spans.some((a, i) =>
            spans.slice(i, i + 2).some((b) => excerpt.slice(a.start, b.end) === ev),
          ));
      if (!exact || !/[\p{L}\p{N}]/u.test(ev)) throw new Error("ungrounded");
      // For recall, surface the checked source, never the provider's unverifiable paraphrase.
      const lead = {
        shiba: "我帮你翻到这句了",
        owl: "能核对的是这一句",
        purr_cat: "我陪你再看一眼这句",
        kanshan: "我们先把原句留在这里",
      };
      return {
        speaker: obj.speaker,
        text: `${lead[speaker]}：「${ev}」`,
        ...(sticker ? { sticker } : {}),
      };
    }
    const raw = typeof obj.text === "string" ? obj.text.trim() : "";
    if (!raw || raw.length > 240) throw new Error("invalid_reply");
    const ending = detachedSignOff[speaker];
    const text = ending ? raw.replace(ending, "$1") : raw;
    if (p.mode === "handoff" && !addsToTable(text, p.turns.at(-1)!.text, floor)) return null;
    if (!text) throw new Error("invalid_reply");
    if (p.mode === "reader" && floor === "support" && prescribesTask(text))
      throw new Error("off_intent");
    const sticker = isValidSticker(obj.sticker) ? obj.sticker : undefined;
    const single: PetReply = { speaker: obj.speaker, text, ...(sticker ? { sticker } : {}) };
    return attachPicks([single], picks, obj?.referencedPostIds)[0];
  } catch (e) {
    if (signal.aborted) throw new Error("cancelled");
    if (timeout.aborted || (e as Error)?.name === "TimeoutError") throw new Error("timeout");
    const code = (e as Error)?.message;
    throw new Error(
      ["access", "limited", "upstream", "invalid_reply", "ungrounded", "off_intent"].includes(code)
        ? code
        : "upstream",
    );
  }
}
