/**
 * 圆桌节拍：A（lively）轻快接话 / B（cozy）放慢陪伴。
 *
 * 纯函数，不引用模型或网络；页面、测试与静态包都可以直接使用。
 */

export type VibeMode = "lively" | "cozy";

/** 倾听、害怕、求鼓励与“想安静”时切到 B 拍；其余保持轻快的 A 拍。 */
const cozyNeeds = new Set(["listen", "fear", "encourage", "quiet"]);

export function resolveVibe(floor: string, need: string): VibeMode {
  return floor === "support" || cozyNeeds.has(need) ? "cozy" : "lively";
}

const SENTENCE_END = "。！？…";
const CLOSERS = new Set(Array.from("」』”’）)》】"));
const OPENERS = new Set(Array.from("「『“‘（(《【"));

/**
 * 把一句回复拆成 1–2 个自然气口。
 *
 * 只有整段 ≥ 22 字、且切完两边都 ≥ 6 字时才拆；只在句末标点处、且不在引号里拆，
 * 所以短回复、引文和书名号里的句子都原样保留。
 */
export function splitReplyBeats(text: string): string[] {
  const raw = text.trim();
  if (!raw) return [];
  if (raw.length < 22) return [raw];

  const cuts: number[] = [];
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (OPENERS.has(ch)) {
      depth++;
      continue;
    }
    if (CLOSERS.has(ch)) {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth !== 0 || !SENTENCE_END.includes(ch)) continue;
    let end = i + 1;
    while (end < raw.length && SENTENCE_END.includes(raw[end])) end++;
    while (end < raw.length && CLOSERS.has(raw[end])) end++;
    cuts.push(end);
    i = end - 1;
  }

  let best: { left: string; right: string; gap: number } | null = null;
  for (const end of cuts) {
    const left = raw.slice(0, end).trim();
    const right = raw.slice(end).trim();
    if (left.length < 6 || right.length < 6) continue;
    const gap = Math.abs(left.length - right.length);
    if (!best || gap < best.gap) best = { left, right, gap };
  }
  return best ? [best.left, best.right] : [raw];
}

/** 第二拍及之后的停顿：cozy 比 lively 更慢，给读者留出呼吸的空。 */
export function beatDelayMs(index: number, vibe: VibeMode): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  const start = vibe === "cozy" ? 900 : 520;
  const step = vibe === "cozy" ? 300 : 180;
  return Math.round(start + (Math.floor(index) - 1) * step);
}