/**
 * 24 枚贴纸目录：4 位伙伴 × 6 个固定情绪。
 *
 * 这个模块只描述“说什么、长什么样、配什么声音”，不依赖任何模型或服务端代码，
 * 所以静态 GitHub Pages 的公开包可以安全地引用它。
 */
import type { Speaker } from "@/types";
import type { PetSoundId } from "./pet-sound.ts";
import { isNegativeEmotion, type TurnEmotion } from "./turn-intent.ts";

export const STICKER_SPEAKERS = ["kanshan", "nuonuo", "yuangu", "yaoyao"] as const;
export const STICKER_MOODS = ["wave", "listen", "curious", "cheer", "offer", "sleepy"] as const;
/** 情绪档位：负面轮专用，独立于 24 枚正典目录，绝不与 cheer 笑脸混用。 */
export const EMOTION_MOODS = ["fierce", "comfort", "smirk", "note"] as const;

export type StickerSpeaker = (typeof STICKER_SPEAKERS)[number];
export type StickerMood = (typeof STICKER_MOODS)[number];
export type EmotionMood = (typeof EMOTION_MOODS)[number];
export type StickerId = `${StickerSpeaker}_${StickerMood | EmotionMood}`;

export type Sticker = {
  id: StickerId;
  speaker: StickerSpeaker;
  mood: StickerMood | EmotionMood;
  label: string;
  fallbackEmoji: string;
  sound: PetSoundId;
  /** 相对资源名，例如 stickers/nuonuo_cheer.webp；图未就绪时用 fallbackEmoji。 */
  assetFile: string;
};

type SpeakerSheet = {
  labels: Record<StickerMood, string>;
  emoji: Record<StickerMood, string>;
  sounds: Record<StickerMood, PetSoundId>;
};

const sheets: Record<StickerSpeaker, SpeakerSheet> = {
  kanshan: {
    labels: {
      wave: "看山抬爪打招呼",
      listen: "看山认真听你说",
      curious: "看山歪头好奇",
      cheer: "看山为你高兴",
      offer: "看山递来一杯温茶",
      sleepy: "看山在窗边打盹",
    },
    emoji: { wave: "🦊", listen: "🦊", curious: "🦊", cheer: "🦊", offer: "🍵", sleepy: "🦊" },
    sounds: { wave: "tea", listen: "page", curious: "page", cheer: "stamp", offer: "tea", sleepy: "purr" },
  },
  nuonuo: {
    labels: {
      wave: "糯糯蹭过来",
      listen: "糯糯竖起耳朵",
      curious: "糯糯尾巴打个问号",
      cheer: "糯糯尾巴开花",
      offer: "糯糯推来软垫",
      sleepy: "糯糯团成一团",
    },
    emoji: { wave: "🐱", listen: "🐱", curious: "🐱", cheer: "😸", offer: "🧶", sleepy: "😴" },
    sounds: {
      wave: "meow",
      listen: "purr",
      curious: "meow",
      cheer: "meow",
      offer: "sticker_plop",
      sleepy: "purr",
    },
  },
  yuangu: {
    labels: {
      wave: "圆咕点点头",
      listen: "圆咕歪头细听",
      curious: "圆咕眼睛放大",
      cheer: "圆咕拍拍翅膀",
      offer: "圆咕叼来书签",
      sleepy: "圆咕单脚睡着",
    },
    emoji: { wave: "🦉", listen: "🦉", curious: "🦉", cheer: "🦉", offer: "🔖", sleepy: "🦉" },
    sounds: {
      wave: "coo",
      listen: "coo",
      curious: "coo",
      cheer: "coo",
      offer: "sticker_plop",
      sleepy: "purr",
    },
  },
  yaoyao: {
    labels: {
      wave: "摇摇摇尾巴",
      listen: "摇摇趴下听你说",
      curious: "摇摇凑近闻闻",
      cheer: "摇摇原地转圈",
      offer: "摇摇叼来小毯子",
      sleepy: "摇摇肚皮朝天",
    },
    emoji: { wave: "🐕", listen: "🐕", curious: "🐕", cheer: "🐶", offer: "🧺", sleepy: "🐕" },
    sounds: {
      wave: "bark",
      listen: "purr",
      curious: "bark",
      cheer: "bark",
      offer: "sticker_plop",
      sleepy: "purr",
    },
  },
};

export const STICKERS: readonly Sticker[] = STICKER_SPEAKERS.flatMap((speaker) =>
  STICKER_MOODS.map((mood) => ({
    id: `${speaker}_${mood}` as StickerId,
    speaker,
    mood,
    label: sheets[speaker].labels[mood],
    fallbackEmoji: sheets[speaker].emoji[mood],
    sound: sheets[speaker].sounds[mood],
    assetFile: `stickers/${speaker}_${mood}.webp`,
  })),
);

export const STICKER_IDS: readonly StickerId[] = STICKERS.map((sticker) => sticker.id);

const emotionSheets: Record<
  EmotionMood,
  { owner: StickerSpeaker; label: string; emoji: string; sound: PetSoundId }
> = {
  fierce: { owner: "yaoyao", label: "摇摇护短拍桌", emoji: "💢", sound: "bark" },
  comfort: { owner: "nuonuo", label: "糯糯心疼递纸", emoji: "💧", sound: "purr" },
  smirk: { owner: "yuangu", label: "圆咕推眼镜看穿", emoji: "✨", sound: "coo" },
  note: { owner: "kanshan", label: "看山记本撑腰", emoji: "📝", sound: "page" },
};
export const EMOTION_STICKERS: readonly Sticker[] = EMOTION_MOODS.map((mood) => ({
  id: `${emotionSheets[mood].owner}_${mood}` as StickerId,
  speaker: emotionSheets[mood].owner,
  mood,
  label: emotionSheets[mood].label,
  fallbackEmoji: emotionSheets[mood].emoji,
  sound: emotionSheets[mood].sound,
  assetFile: `${emotionSheets[mood].owner}-${mood}.webp`,
}));

const byId = new Map<string, Sticker>(
  [...STICKERS, ...EMOTION_STICKERS].map((sticker) => [sticker.id, sticker]),
);

export function isValidSticker(id: unknown): id is StickerId {
  return typeof id === "string" && byId.has(id);
}

/** 按 ID 取贴纸（含情绪档位）；未知 ID 返回 undefined，调用方宁可不显示。 */
export function getSticker(id: unknown): Sticker | undefined {
  return typeof id === "string" ? byId.get(id) : undefined;
}

/**
 * 情绪 × 说话人 → 贴纸。负面轮严格映射，绝不返回 cheer：
 * angry/betrayed → 摇摇 fierce / 圆咕 smirk / 看山 note（糯糯保持 listen 温柔站队）；
 * hurt/heartbreak/anxious → 糯糯 comfort / 看山 note（摇摇、圆咕 listen 安静陪着）。
 */
export function emotionStickerFor(
  speaker: Speaker | StickerSpeaker,
  emotion: TurnEmotion,
): Sticker | undefined {
  if (!isNegativeEmotion(emotion)) return undefined;
  const owner = stickerSpeakerFor(speaker);
  const fierce = emotion === "angry" || emotion === "betrayed";
  const mood: EmotionMood | "listen" =
    owner === "kanshan"
      ? "note"
      : owner === "nuonuo"
        ? "comfort"
        : owner === "yaoyao"
          ? fierce
            ? "fierce"
            : "listen"
          : fierce
            ? "smirk"
            : "listen";
  return byId.get(`${owner}_${mood}`);
}

const speakerPrefix: Record<Speaker, StickerSpeaker> = {
  kanshan: "kanshan",
  purr_cat: "nuonuo",
  owl: "yuangu",
  shiba: "yaoyao",
};

/** 内部 Speaker ID 永远不变；贴纸前缀只是展示层的新名字。 */
export function stickerSpeakerFor(speaker: Speaker | StickerSpeaker): StickerSpeaker {
  return isStickerSpeaker(speaker) ? speaker : speakerPrefix[speaker];
}

export function stickersForSpeaker(speaker: StickerSpeaker | Speaker): readonly Sticker[] {
  const owner = isStickerSpeaker(speaker) ? speaker : stickerSpeakerFor(speaker);
  return STICKERS.filter((sticker) => sticker.speaker === owner);
}

function isStickerSpeaker(value: string): value is StickerSpeaker {
  return (STICKER_SPEAKERS as readonly string[]).includes(value);
}

/** 图还没加载出来时的兜底：永远返回一张存在的贴纸。内部 Speaker ID 也接受。 */
export function pickFallbackSticker(
  speaker: StickerSpeaker | Speaker,
  mood: StickerMood,
): Sticker {
  const owner = isStickerSpeaker(speaker) ? speaker : stickerSpeakerFor(speaker);
  return byId.get(`${owner}_${mood}` as StickerId) ?? STICKERS[0];
}