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
  ctx.fillStyle = "#f7f0e3";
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

function paintTapeAndBook(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(W / 2, 54);
  ctx.rotate(-0.045);
  ctx.fillStyle = "rgba(214,168,138,0.5)";
  ctx.fillRect(-86, -12, 172, 24);
  ctx.fillStyle = "rgba(255,255,255,0.26)";
  for (let x = -78; x < 84; x += 14) ctx.fillRect(x, -12, 4, 24);
  ctx.restore();

  ctx.strokeStyle = "rgba(74,63,54,0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(46, 48);
  ctx.quadraticCurveTo(58, 42, 70, 48);
  ctx.lineTo(70, 60);
  ctx.quadraticCurveTo(58, 55, 46, 60);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(70, 48);
  ctx.quadraticCurveTo(82, 42, 94, 48);
  ctx.lineTo(94, 60);
  ctx.quadraticCurveTo(82, 55, 70, 60);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(70, 48);
  ctx.lineTo(70, 60);
  ctx.stroke();
}

function paintDateBadge(ctx: CanvasRenderingContext2D, day: DiaryDay): void {
  label(ctx, "糯糯手账", PAD, 96, 11, ACCENT, "left", 600);
  const text = diaryDateLabel(day.date);
  ctx.font = font(13, 600);
  const width = Math.max(82, ctx.measureText(text).width + 30);
  roundedRectPath(ctx, PAD, 104, width, 28, 14);
  ctx.fillStyle = "rgba(196,122,90,0.14)";
  ctx.fill();
  ctx.strokeStyle = "rgba(181,111,82,0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
  label(ctx, text, PAD + width / 2, 122.5, 13, ACCENT, "center", 600);
}

function paintQuote(ctx: CanvasRenderingContext2D, data: DiaryCardData): void {
  const x = PAD,
    y = 156,
    w = INNER,
    h = 226;
  ctx.save();
  ctx.shadowColor = "rgba(122,96,74,0.16)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  roundedRectPath(ctx, x, y, w, h, 20);
  ctx.fillStyle = "rgba(255,252,246,0.92)";
  ctx.fill();
  ctx.restore();
  roundedRectPath(ctx, x, y, w, h, 20);
  ctx.strokeStyle = "rgba(181,111,82,0.16)";
  ctx.lineWidth = 1;
  ctx.stroke();

  label(ctx, "「", x + 18, y + 42, 34, "rgba(181,111,82,0.55)", "left", 600);
  const quote = data.day.quote?.trim();
  if (quote) {
    ctx.font = font(17, 400);
    const lines = wrapCjkText(quote, w - 64, (value) => ctx.measureText(value).width, 4);
    lines.forEach((line, i) => label(ctx, line, x + 32, y + 58 + i * 29, 17, INK));
  } else {
    label(ctx, "今天还没有摘句，手账先替你留着这一页。", x + 32, y + 62, 15, SOFT_INK);
  }
  const source = data.day.sourceTitle?.trim();
  if (source) label(ctx, `—— ${source}`, x + 32, y + h - 22, 11.5, SOFT_INK);
  else label(ctx, "毛茸茸圆桌 · 本地摘录", x + 32, y + h - 22, 11.5, SOFT_INK);
}

function paintTags(ctx: CanvasRenderingContext2D, data: DiaryCardData): number {
  const tags = data.summary.topTags.slice(0, 6);
  let x = PAD,
    y = 402;
  if (!tags.length) {
    label(ctx, "心情：还在慢慢辨认", PAD, y + 15, 12.5, SOFT_INK);
    return y + 26;
  }
  for (const { tag, count } of tags) {
    const text = count > 1 ? `${tag} ×${count}` : tag;
    ctx.font = font(12.5, 500);
    const width = Math.min(INNER, ctx.measureText(text).width + 26);
    if (x + width > W - PAD) {
      x = PAD;
      y += 34;
    }
    roundedRectPath(ctx, x, y, width, 26, 13);
    ctx.fillStyle = "rgba(181,111,82,0.13)";
    ctx.fill();
    ctx.strokeStyle = "rgba(181,111,82,0.26)";
    ctx.lineWidth = 1;
    ctx.stroke();
    label(ctx, text, x + width / 2, y + 17.5, 12.5, ACCENT, "center", 500);
    x += width + 8;
  }
  return y + 34;
}

function paintReflection(ctx: CanvasRenderingContext2D, data: DiaryCardData, fromY: number): void {
  const y = Math.max(fromY + 18, 468);
  label(ctx, "给自己的一句话", PAD, y, 11, SAGE, "left", 600);
  const reflection = data.day.reflection?.trim();
  if (!reflection) {
    label(ctx, "今天先不写也没关系，手账会等你。", PAD, y + 26, 14, SOFT_INK);
    return;
  }
  ctx.font = font(14.5, 400, "italic");
  const lines = wrapCjkText(reflection, INNER, (value) => ctx.measureText(value).width, 2);
  lines.forEach((line, i) =>
    label(ctx, line, PAD, y + 26 + i * 24, 14.5, INK, "left", 400, "italic"),
  );
}

function paintMiniSummary(ctx: CanvasRenderingContext2D, data: DiaryCardData): void {
  const y = 552;
  ctx.strokeStyle = "rgba(122,107,92,0.2)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  const mood = data.summary.topTags.length
    ? data.summary.topTags
        .slice(0, 3)
        .map((t) => t.tag)
        .join(" · ")
    : "还在慢慢辨认";
  label(ctx, `心情：${mood}`, PAD, y + 24, 12, SOFT_INK);
  const stamps = data.summary.petNotes.length;
  label(
    ctx,
    `读过 ${data.summary.readingCount} 篇 · ${stamps ? `收到 ${stamps} 枚伙伴印章` : "窗边一直亮着灯"}`,
    PAD,
    y + 46,
    12,
    SOFT_INK,
  );
}

function paintPetStamp(ctx: CanvasRenderingContext2D, data: DiaryCardData): void {
  const stampLabel =
    data.day.petStamp?.label ?? data.summary.petNotes[0]?.stamp ?? "糯糯手账";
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
  paintTapeAndBook(ctx);
  paintDateBadge(ctx, data.day);
  paintQuote(ctx, data);
  const afterTags = paintTags(ctx, data);
  paintReflection(ctx, data, afterTags);
  paintMiniSummary(ctx, data);
  paintPetStamp(ctx, data);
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