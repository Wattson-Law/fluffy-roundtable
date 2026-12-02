import type { Speaker } from "@/types";
import type { TurnEmotion } from "./turn-intent";

/** Painted chair order, left to right in the 960 × 640 master. */
export const seats: Speaker[] = ["kanshan", "purr_cat", "owl", "shiba"];
export function gaze(pet: Speaker, speaker?: Speaker) {
  if (!speaker || pet === speaker) return "center";
  return seats.indexOf(speaker) > seats.indexOf(pet) ? "right" : "left";
}
const fierce = { shiba: ["太过分了！", "我替你汪他！"], purr_cat: ["太委屈了…", "抱抱你"], owl: ["记账本上", "站不住脚"], kanshan: ["我在听", "记下了"] };
const tender = { shiba: ["别委屈自己！"], purr_cat: ["好心疼…", "递纸巾"], owl: ["看他行动"], kanshan: ["这桌一直在"] };
const light = { shiba: ["我也觉得"], purr_cat: ["嗯嗯…"], owl: ["有意思"], kanshan: ["展开说说"] };
const reactions: Record<TurnEmotion, Record<Speaker, string[]>> = {
  angry: fierce, betrayed: fierce, hurt: tender, heartbreak: tender, anxious: tender,
  happy: light, neutral: light, playful: light,
};
export function listeners(emotion: TurnEmotion, speaker: Speaker, beat: number) {
  const others = seats.filter(p => p !== speaker);
  return [0, 1].map(offset => {
    const pet = others[(beat + offset) % others.length];
    const options = reactions[emotion][pet];
    return { pet, text: options[beat % options.length] };
  });
}

export const handoffs = {
  shiba: { choice: "🐾 给摇摇叼走", reply: "叼走扔窗外啦！", stamp: "🐾 已被摇摇叼出窗外" },
  owl: { choice: "🏷️ 给圆咕归档", reply: "已归档·不配占脑容量", stamp: "🏷️ 圆咕已归档 · 不配占脑容量" },
} as const;
export type WorryPet = keyof typeof handoffs;
