/**
 * 糯糯手账 PNG 卡片：纯 Canvas 2D，4:5、1080×1350（2× 高清），
 * 温暖的水彩棉纸底 + 和纸胶带 + 摘句 + 心情印章 + 毛茸茸小印章。
 * 卡片里只画内容，不画任何按钮。
 */
import type { DiaryDay } from "@/types";
import { diaryDateLabel, type DiarySummary } from "./diary-summary.ts";

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;
const SCALE = 2;
const W = CARD_WIDTH / SCALE; // 540 设计宽
const H = CARD_HEIGHT / SCALE; // 675 设计高
const PAD = 44;
const INNER = W - PAD * 2;

export const CJK_FONT =
  '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';

const INK = "#4a3f36";
const SOFT_INK = "#7c6b5c";
const ACCENT = "#b56f52";
const SAGE = "#7f9273";

export type DiaryCardData = {
  portrait?: CanvasImageSource;
  day: DiaryDay;
  summary: DiarySummary;
};

type Doc = Pick<Document, "createElement">;

const font = (size: number, weight: number | string = 400, style = "") =>
  `${style ? `${style} ` : ""}${weight} ${size}px ${CJK_FONT}`;

const START_FORBIDDEN = new Set(Array.from("」』”’）)》】、，。！？：；…·"));
const END_FORBIDDEN = new Set(Array.from("「『“‘（(《【"));

/**
 * 手动贪心折行：逐字测量，绝不让标点落在行首或开引号落在行尾。
 * 超过 maxLines 时用省略号收住，卡片永远不会溢出。
 */
export function wrapCjkText(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
  maxLines = 3,
): string[] {
  const chars = Array.from(text.trim().replace(/\s+/g, " "));
  if (!chars.length) return [];
  const lines: string[] = [];
  let line = "";
  for (const ch of chars) {
    if (line && measure(line + ch) > maxWidth) {
      if (START_FORBIDDEN.has(ch)) {
        lines.push(line + ch);
        line = "";
        continue;
      }
      const last = Array.from(line).at(-1) ?? "";
      if (END_FORBIDDEN.has(last)) {
        const kept = Array.from(line).slice(0, -1).join("");
        if (kept) lines.push(kept);
        line = last + ch;
      } else {
        lines.push(line);
        line = ch;
      }
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const tail = Array.from(kept[maxLines - 1]);
  tail[tail.length - 1] = "…";
  kept[maxLines - 1] = tail.join("");
  return kept;
}

/** 自己画的圆角矩形；不依赖 Safari 上会崩的 ctx.roundRect。 */
export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function label(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = "left",
  weight: number | string = 400,
  style = "",
): void {
  ctx.font = font(size, weight, style);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(value, x, y);
}

function paintPaper(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#fff9ee";
  ctx.fillRect(0, 0, W, H);
  const washes: [number, number, number, string][] = [
    [72, 96, 150, "rgba(226,181,148,0.36)"],
    [472, 148, 180, "rgba(190,206,178,0.32)"],
    [96, 470, 170, "rgba(214,178,196,0.24)"],
    [430, 560, 200, "rgba(196,206,222,0.22)"],
    [270, 330, 230, "rgba(255,250,238,0.45)"],
  ];
  for (const [x, y, r, color] of washes) {
    const wash = ctx.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, color);
    wash.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = wash;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 棉纸颗粒：固定种子，每次导出都一样。
  let seed = 20261201;
  for (let i = 0; i < 220; i++) {
    seed = (seed * 16807) % 2147483647;
    const x = (seed / 2147483647) * W;
    seed = (seed * 16807) % 2147483647;
    const y = (seed / 2147483647) * H;
    seed = (seed * 16807) % 2147483647;
    const r = 0.4 + (seed / 2147483647) * 1.3;
    ctx.fillStyle = i % 3 ? "rgba(120,96,74,0.055)" : "rgba(255,255,255,0.4)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function rule(ctx: CanvasRenderingContext2D, y: number) {
  ctx.strokeStyle = "rgba(138,110,78,.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
}

function paintDateBadge(ctx: CanvasRenderingContext2D, day: DiaryDay) {
  label(ctx, "糯糯阅读日记", PAD, 45, 14, ACCENT, "left", 600);
  label(ctx, diaryDateLabel(day.date), PAD, 105, 48, INK, "left", 700);
  ctx.fillStyle = "#dda280";
  roundedRectPath(ctx, PAD, 118, 80, 5, 3);
  ctx.fill();
}

function paintQuote(ctx: CanvasRenderingContext2D, data: DiaryCardData) {
  const quote = data.day.quote || "今天还没有摘句，手账先替你留着这一页。";
  const measure = (v: string) => ctx.measureText(v).width;
  ctx.font = font(25, 650);
  const lines = wrapCjkText(quote, INNER - 38, measure, 3);
  label(ctx, "“", PAD - 8, 174, 42, ACCENT);
  for (const [i, line] of lines.entries()) {
    const y = 180 + i * 35;
    ctx.font = font(25, 650);
    const w = Math.min(INNER - 10, measure(line) + 18);
    ctx.fillStyle = "rgba(239,190,103,0.34)";
    roundedRectPath(ctx, PAD + 10, y - 19, w, 28, 5);
    ctx.fill();
    label(ctx, line, PAD + 18, y + 2, 25, INK, "left", 650);
  }
  const source = data.day.sourceTitle || "窗边的本地摘录";
  ctx.font = font(16, 500);
  label(ctx, wrapCjkText(`《${source}》`, INNER, measure, 1)[0], PAD, 295, 16, SOFT_INK);
}

function paintTags(ctx: CanvasRenderingContext2D, data: DiaryCardData): number {
  let x = PAD,
    y = 315;
  if (!data.summary.topTags.length) label(ctx, "心情：还在慢慢辨认", PAD, y + 23, 16, SOFT_INK);
  for (const [i, { tag }] of data.summary.topTags.slice(0, 4).entries()) {
    ctx.font = font(15, 600);
    const text = wrapCjkText(`#${tag}`, INNER / 2 - 40, (v) => ctx.measureText(v).width, 1)[0];
    const width = ctx.measureText(text).width + 24;
    if (x + width > W - PAD) {
      x = PAD;
      y += 35;
    }
    ctx.fillStyle = i % 2 ? "#dce3cf" : "#f0d5bd";
    roundedRectPath(ctx, x, y, width, 28, 14);
    ctx.fill();
    label(ctx, text, x + 12, y + 20, 15, INK, "left", 600);
    x += width + 8;
  }
  return 397;
}

function paintReflection(ctx: CanvasRenderingContext2D, data: DiaryCardData, y: number) {
  rule(ctx, y);
  label(ctx, "给自己的一句话", PAD, y + 23, 13, SAGE, "left", 600);
  ctx.font = font(21);
  const lines = wrapCjkText(
    data.day.reflection || "今天先不写也没关系，手账会等你。",
    INNER,
    (v) => ctx.measureText(v).width,
    2,
  );
  lines.forEach((line, i) => label(ctx, line, PAD, y + 56 + i * 30, 21, INK));
}

function paintMiniSummary(ctx: CanvasRenderingContext2D, data: DiaryCardData) {
  rule(ctx, 502);
  label(ctx, `读过 ${data.summary.readingCount} 篇 · 糯糯的小结`, PAD, 538, 18, INK, "left", 600);
  ctx.font = font(17);
  const tags = data.summary.topTags.map((t) => t.tag).join("、") || "还在慢慢辨认";
  wrapCjkText(`心情：${tags}`, INNER - 112, (v) => ctx.measureText(v).width, 2).forEach((line, i) =>
    label(ctx, line, PAD, 571 + i * 27, 17, SOFT_INK),
  );
}

function paintPetStamp(ctx: CanvasRenderingContext2D, data: DiaryCardData): void {
  const stampLabel = data.day.petStamp?.label ?? data.summary.petNotes[0]?.stamp ?? "糯糯手账";
  const cx = W - PAD - 34,
    cy = 600;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.14);
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.stroke();
  // 一个简单的小肉垫：掌心 + 四枚脚趾。
  ctx.fillStyle = "rgba(181,111,82,0.4)";
  ctx.beginPath();
  ctx.ellipse(0, 6, 8, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [tx, ty] of [
    [-9, -6],
    [-3, -11],
    [4, -11],
    [10, -5],
  ]) {
    ctx.beginPath();
    ctx.arc(tx, ty, 3.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  label(ctx, stampLabel, cx, cy + 38, 10.5, ACCENT, "center", 600);
}

function paintFooter(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = "rgba(122,107,92,0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, 646);
  ctx.lineTo(W - PAD, 646);
  ctx.stroke();
  label(ctx, "毛茸茸圆桌 · 糯糯手账", W / 2, 663, 10.5, SOFT_INK, "center", 500);
  label(ctx, "本地生成 · 不上传", W - PAD, 663, 9, "rgba(124,107,92,0.6)", "right");
}

export function paintDiaryCard(ctx: CanvasRenderingContext2D, data: DiaryCardData): void {
  paintPaper(ctx);
  paintDateBadge(ctx, data.day);
  paintQuote(ctx, data);
  const afterTags = paintTags(ctx, data);
  paintReflection(ctx, data, afterTags);
  paintMiniSummary(ctx, data);
  if (data.portrait) ctx.drawImage(data.portrait, W - PAD - 104, 536, 104, 104);
  else paintPetStamp(ctx, data);
  paintFooter(ctx);
}

function resolveDoc(doc?: Doc): Doc {
  if (doc) return doc;
  if (typeof document !== "undefined") return document;
  throw new Error("diary_card_requires_dom");
}

export function renderDiaryCardCanvas(data: DiaryCardData, doc?: Doc): HTMLCanvasElement {
  const canvas = resolveDoc(doc).createElement("canvas") as HTMLCanvasElement;
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("diary_card_requires_canvas_2d");
  ctx.save();
  ctx.scale(SCALE, SCALE);
  paintDiaryCard(ctx, data);
  ctx.restore();
  return canvas;
}

/** 返回 PNG data URL：调用方自己决定下载、复制还是展示。 */
export function exportDiaryCardPng(data: DiaryCardData, doc?: Doc): string {
  return renderDiaryCardCanvas(data, doc).toDataURL("image/png");
}
