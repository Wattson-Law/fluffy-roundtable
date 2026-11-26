import type { DialogueLine, RoundtableResult, ZhihuItem } from "@/types";
import { selectComment } from "./companion";

type Row = Pick<ZhihuItem, "title" | "url" | "author" | "comments" | "origin">;
/** A sentence round has one reading source. The model cannot substitute an attractive but different quote. */
export function focusRound(r: RoundtableResult, source: Row, excerpt: string): RoundtableResult {
  const quoted = {
    sourceTag: "READ_0",
    sourceTitle: source.title,
    sourceUrl: source.url,
    sourceAuthor: source.author,
  };
  const owl: DialogueLine = {
    speaker: "owl",
    mood: "glasses",
    text: "我们就从你夹下来的这句慢慢读起。前后两句也一并留着，随时点开对照它原本的语境。",
    quoteRef: {
      ...quoted,
      kind: "bookmark",
      excerpt,
      reason: source.origin ? "试读正文 · 你的书签" : "作者正文 · 你的书签",
    },
  };
  const comment = selectComment([source]);
  const dog: DialogueLine =
    source.origin === "sample"
      ? r.dialogues.find((d) => d.speaker === "shiba")!
      : comment
        ? {
            speaker: "shiba",
            mood: "happy",
            text: comment.contrast
              ? "我在评论区也翻到一位不同经历的读者，把原话夹在这儿给你作参考——它是一种真实体验，不算作者的定论。"
              : "评论区还有一条读者补充，我也顺手摆上桌；它来自读者留言，不一定是在反驳作者。",
            quoteRef: {
              sourceTag: "READ_0",
              sourceTitle: source.title,
              sourceUrl: source.url,
              excerpt: comment.excerpt,
              reason: "原帖精选评论 · 读者留言",
            },
          }
        : {
            speaker: "shiba",
            mood: "calm",
            text: "我探头看了一圈，这篇原帖没有返回可核对的精选评论。我不替读者编感受，你觉得这句哪里戳到你了，咱们就顺着你的感觉聊。",
          };
  const card = r.meta.llmUsed
    ? r.controlCard
    : {
        ...r.controlCard,
        oneLineTakeaway: "把夹下来的原话和自己的理解分开记。",
        microAction: "在这句话旁边写下一个具体的例子，或者一个还想问的问题。",
      };
  const host: DialogueLine = {
    speaker: "kanshan",
    mood: "calm",
    text: "你夹的这句和原帖我都收进这张小卡里了。今天要不要夹进手账，完全由你拍板。",
  };
  const extra = r.dialogues.find(
    (d) => d.speaker === "owl" && d.quoteRef?.sourceTag.startsWith("EXT_"),
  );
  const cat = r.dialogues.find((d) => d.speaker === "purr_cat")!;
  return { ...r, controlCard: card, dialogues: [cat, owl, ...(extra ? [extra] : []), dog, host] };
}
