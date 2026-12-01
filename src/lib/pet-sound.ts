/**
 * 毛茸茸圆桌 · 程序化音效（Web Audio，零素材、零依赖、零 CSP 例外）
 *
 * 所有声音都在浏览器里即时合成：软起音、低音量、短尾音，像小屋里的纸、茶和毛。
 * 没有 window 或 AudioContext 时全部安全地什么都不做，服务端渲染与 node --test 都不受影响。
 */

export type PetSoundId =
  | "meow"
  | "purr"
  | "bark"
  | "coo"
  | "tea"
  | "page"
  | "sticker_plop"
  | "stamp";

export const PET_SOUND_IDS: readonly PetSoundId[] = [
  "meow",
  "purr",
  "bark",
  "coo",
  "tea",
  "page",
  "sticker_plop",
  "stamp",
];

const MUTE_KEY = "fr.sound.v1";
/** 全局静音只属于这台设备，绝不写进 Book/房间存档。 */
type AudioScope = Window & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

let context: AudioContext | null = null;
let muted: boolean | null = null;

function audioScope(): AudioScope | null {
  return typeof window === "undefined" ? null : (window as AudioScope);
}

function readMuted(): boolean {
  const scope = audioScope();
  if (!scope) return muted ?? false;
  try {
    const raw = scope.localStorage.getItem(MUTE_KEY);
    muted = raw === "1" || raw === "true";
  } catch {
    muted = muted ?? false;
  }
  return muted ?? false;
}

export function isSoundMuted(): boolean {
  return readMuted();
}

export function setSoundMuted(next: boolean): void {
  muted = next;
  const scope = audioScope();
  if (!scope) return;
  try {
    scope.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
  } catch {
    /* private mode: the in-memory switch still holds for this page. */
  }
  if (next && context) {
    try {
      void context.suspend();
    } catch {
      /* an already-closed context is fine. */
    }
  }
}

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (context) return context;
  const scope = audioScope();
  const Ctor = scope?.AudioContext ?? scope?.webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
  } catch {
    context = null;
  }
  return context;
}

/** 第一次指针/键盘手势里调用：创建并唤醒 AudioContext，之后 playPetSound 才发得出声。 */
export async function unlockPetAudio(): Promise<AudioContext | null> {
  const ctx = audioContext();
  if (!ctx) return null;
  try {
    if (ctx.state === "suspended") await ctx.resume();
  } catch {
    /* iOS 偶发拒绝；下一次手势会再试。 */
  }
  return ctx;
}

function envelope(
  ctx: AudioContext,
  at: number,
  attack: number,
  hold: number,
  release: number,
  peak: number,
): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  gain.gain.setValueAtTime(Math.max(0.0002, peak), at + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  gain.connect(ctx.destination);
  return gain;
}

function tone(
  ctx: AudioContext,
  at: number,
  shape: OscillatorType,
  from: number,
  to: number,
  length: number,
  peak: number,
  cutoff = 2400,
): void {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, at);
  const gain = envelope(ctx, at, 0.03, Math.max(0, length - 0.09), 0.06, peak);
  osc.type = shape;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.linearRampToValueAtTime(to, at + length);
  osc.connect(filter);
  filter.connect(gain);
  osc.start(at);
  osc.stop(at + length + 0.08);
}

function noise(
  ctx: AudioContext,
  at: number,
  length: number,
  peak: number,
  filterType: BiquadFilterType,
  fromHz: number,
  toHz: number,
): void {
  const frames = Math.max(1, Math.floor(ctx.sampleRate * length));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // 固定种子，声音每次都一样，也不依赖 Math.random。
  let seed = 20240517;
  for (let i = 0; i < frames; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(fromHz, at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), at + length);
  const gain = envelope(ctx, at, 0.02, Math.max(0, length - 0.07), 0.05, peak);
  source.connect(filter);
  filter.connect(gain);
  source.start(at);
  source.stop(at + length + 0.05);
}

function meow(ctx: AudioContext, at: number): void {
  tone(ctx, at, "triangle", 640, 900, 0.14, 0.045, 2200);
  tone(ctx, at + 0.13, "triangle", 880, 520, 0.24, 0.04, 1800);
}

function purr(ctx: AudioContext, at: number): void {
  // 低低的胸腔震动：一条很轻的低频，加上一点气声。
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(260, at);
  osc.type = "triangle";
  osc.frequency.setValueAtTime(58, at);
  gain.gain.setValueAtTime(0.0001, at);
  for (let i = 0; i < 22; i++) {
    const t = at + i * 0.055;
    gain.gain.linearRampToValueAtTime(i % 2 ? 0.022 : 0.04, t);
  }
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.3);
  osc.connect(filter);
  filter.connect(gain);
  osc.start(at);
  osc.stop(at + 1.36);
  noise(ctx, at, 1.1, 0.008, "bandpass", 320, 220);
}

function bark(ctx: AudioContext, at: number): void {
  tone(ctx, at, "triangle", 340, 190, 0.09, 0.05, 1400);
  tone(ctx, at + 0.12, "triangle", 320, 170, 0.08, 0.038, 1200);
}

function coo(ctx: AudioContext, at: number): void {
  tone(ctx, at, "sine", 392, 494, 0.2, 0.038, 1200);
  tone(ctx, at + 0.19, "sine", 494, 392, 0.28, 0.034, 1100);
  noise(ctx, at, 0.5, 0.006, "bandpass", 600, 520);
}

function tea(ctx: AudioContext, at: number): void {
  noise(ctx, at, 0.75, 0.018, "bandpass", 1100, 520);
  tone(ctx, at + 0.04, "sine", 520, 380, 0.6, 0.018, 900);
}

function page(ctx: AudioContext, at: number): void {
  noise(ctx, at, 0.2, 0.026, "highpass", 1600, 3400);
  noise(ctx, at + 0.11, 0.16, 0.018, "highpass", 2200, 4200);
}

function stickerPlop(ctx: AudioContext, at: number): void {
  tone(ctx, at, "sine", 820, 260, 0.11, 0.06, 1600);
  noise(ctx, at, 0.07, 0.012, "lowpass", 1200, 400);
}

function stamp(ctx: AudioContext, at: number): void {
  tone(ctx, at, "sine", 180, 70, 0.16, 0.07, 700);
  noise(ctx, at, 0.09, 0.02, "lowpass", 700, 300);
}

const recipes: Record<PetSoundId, (ctx: AudioContext, at: number) => void> = {
  meow,
  purr,
  bark,
  coo,
  tea,
  page,
  sticker_plop: stickerPlop,
  stamp,
};

/** 播放一枚拟音。未知 id、静音、无音频环境或浏览器拦截，都只是安静地返回。 */
export function playPetSound(id: PetSoundId): void {
  if (!PET_SOUND_IDS.includes(id) || readMuted()) return;
  const ctx = audioContext();
  if (!ctx) return;
  try {
    if (ctx.state === "suspended") void ctx.resume();
    const at = ctx.currentTime + 0.02;
    recipes[id](ctx, at);
  } catch {
    /* 音频永远不能挡住阅读。 */
  }
}
/** A small loop of filtered rain. The caller owns its lifetime (rest, visibility and mute). */
export function startRain(): () => void {
  const ctx = !isSoundMuted() && audioContext();
  if (!ctx) return () => {};
  try {
    const length = ctx.sampleRate * 2, buffer = ctx.createBuffer(1,length,ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i=0;i<length;i++) data[i] = Math.random()*2-1;
    const rain = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    rain.buffer=buffer; rain.loop=true; filter.type="lowpass"; filter.frequency.value=950;
    gain.gain.value=0.023; rain.connect(filter); filter.connect(gain); gain.connect(ctx.destination); rain.start();
    return () => {rain.stop(); rain.disconnect(); filter.disconnect(); gain.disconnect();};
  } catch { return () => {}; }
}
