import type { Speaker, QuoteRef } from "@/types";
import type { Room } from "./companion";
import { correctedConcern } from "./turn-intent.ts";
import type { ReadingOfTurn, TurnContext } from "./turn-intent";
import { selectComment } from "./reading-evidence.ts";

type Reply = { speaker: Speaker; text: string; quoteRef?: QuoteRef };
const byNeed: Record<TurnContext["need"], Speaker> = {
  article: "owl",
  comments: "shiba",
  weigh: "owl",
  fear: "purr_cat",
  obstacle: "shiba",
  encourage: "shiba",
  act: "kanshan",
  rehearse: "shiba",
  listen: "purr_cat",
  quiet: "purr_cat",
  summary: "kanshan",
  ack: "purr_cat",
};
function evidence(room: Room, term?: string): Omit<Reply, "speaker"> {
  const row = room.context.at(-1),
    mark = room.bookmark;
  if (!row)
    return {
      text: "这桌还没带文章进来呢，我手边没有原句。你有哪句话挂在心里，直接带进来就行。",
    };
  const body = row.contentText;
  if (term && !body.includes(term))
    return {
      text: `我把这篇带进来的字来回翻了一遍，没找到「${term}」。我不拿别篇替作者补意思，免得把你带偏。`,
    };
  const q = room.result?.dialogues.find(
    (l) =>
      l.speaker === "owl" &&
      l.quoteRef?.sourceUrl === row.url &&
      l.quoteRef.sourceTag.startsWith("READ_") &&
      l.quoteRef.excerpt &&
      body.includes(l.quoteRef.excerpt) &&
      (!term || l.quoteRef.excerpt.includes(term)),
  )?.quoteRef;
  // Prioritize the reader's clip; do not silently swap in an external or a neighboring article.
  const pinned =
    mark?.url === row.url && body.includes(mark.excerpt) && (!term || mark.excerpt.includes(term));
  const at = term ? body.indexOf(term) : 0;
  const start = Math.max(body.slice(0, at).search(/[^。！？\n]*$/), at - 45, 0);
  const end = body.slice(at + (term?.length ?? 0)).search(/[。！？\n]/);
  const excerpt =
    pinned && mark
      ? mark.excerpt
      : q?.excerpt ||
        body
          .slice(
            start,
            Math.min(start + 150, end < 0 ? body.length : at + (term?.length ?? 0) + end + 1),
          )
          .trim();
  if (!excerpt) return { text: "手边还没有能核对的正文，我先不替作者猜意思。" };
  const definition =
    term &&
    /^(?:[」』”’》\s，,]*)(?:指的是|指的就是|是指|意思是|就是指)/.test(
      excerpt.slice(excerpt.indexOf(term) + term.length),
    );
  return {
    text: term
      ? definition
        ? `我帮你翻到了，作者就在这句里解释了「${term}」。咱们先按这篇的语境读，不硬套成放之四海的规矩。`
        : `能核对的是下面这句——光凭这一段，还分不清作者给「${term}」划了什么界线，你没看漏。`
      : "我把这篇的原话摊在下面了。作者写了什么、我们读完心里起了什么波澜，咱们分开看。",
    quoteRef: {
      sourceTag: `READ_${room.context.length - 1}`,
      sourceUrl: row.url,
      sourceTitle: row.title,
      sourceAuthor: row.author,
      excerpt,
      ...(pinned ? { kind: "bookmark" as const } : {}),
      reason: `${row.origin ? "试读正文" : "作者正文"} · ${pinned ? "你的书签" : "本篇摘录"}`,
    },
  };
}
function comments(room: Room): Omit<Reply, "speaker"> {
  const row = room.context.at(-1);
  if (row?.origin === "sample")
    return {
      text: "我凑近看啦，这本试读册没带评论区——没听到真读者说话，我就不替大家编感受啦。",
    };
  const c = row && selectComment([row]);
  if (!row || !c)
    return {
      text: "我刚探头看了一圈，手边没有这篇可核对的读者评论。没看见别人的声音，也不代表大家都这么想。",
    };
  return {
    text: c.contrast
      ? "评论区里有位读者的经历不太一样，我把原话原封不动夹在下面，给你多一个视角作伴。"
      : "我在评论区捡到一条读者补充，顺手摆上桌——这是读者的个人体验，不算原作者的结论。",
    quoteRef: {
      sourceTag: `READ_${room.context.length - 1}`,
      sourceUrl: row.url,
      sourceTitle: row.title,
      excerpt: c.excerpt,
      reason: "原帖精选评论 · 读者留言",
    },
  };
}
const cheers: Record<Speaker, string> = {
  purr_cat: "我一直站在你这边。窗边的软椅给你暖着，心里打鼓的时候随时回来靠一会儿。",
  owl: "一次尝试不能把你整个人定住。我支持你顺着自己的心意走，不必先向谁证明一定万无一失。",
  shiba: "我相信你，真的。不用跟谁比快慢，照着你自己的步子往前走，我就在旁边陪着你。",
  kanshan: "这一回听你自己的。我支持你做这个决定，今天不用再向任何人交一份理由。",
};
const offers = {
  ride: "这么晚怎么回家确实让人惦记，真不是小题大做。你愿意的话，咱们可以单独想个稳当办法。",
  asking: "听漏了还要再问一次，本来就挺不好意思开口的。要是你想，我可以先陪你练一句？",
  budget: "手头紧和心里想不想做，本来就是两码事。要不要咱们一起先看清最开头要付的那一笔？",
  time: "腾不出时间真不是你不上心，是日子已经塞得太满了。要不要一起看看，哪一小段最不好挪？",
  other: "你已经把最卡心的那块说出来了，在这儿不用从头解释。咱们可以在窗边多坐一会儿。",
};
const steps = {
  ride: "先把最可能晚下班的那一天挑出来，把下班点和末班车时间并排写在一起。今天先只弄清这一天就好。",
  asking: "先只把没听清的那一步轻轻说出来就好，比如：「刚才那一步，能再讲一遍吗？」",
  budget: "先记下起步时躲不开的那一笔。今天不用把一整年的账都算完。",
  time: "先在明天的日程里，替自己圈出一小段谁也抢不走的时间，哪怕只有十分钟。",
  other: "先挑一件你心里不抵触、随时喊停也没关系的小动作。今天做到这儿就够了。",
};
export function replyToTurn(room: Room, text: string, turn: ReadingOfTurn): Reply {
  const { need, willing, barrier } = turn.next,
    speaker = turn.named ?? byNeed[need];
  const line = (text: string): Reply => ({ speaker, text });
  switch (need) {
    case "article":
      return { speaker, ...evidence(room, turn.term) };
    case "comments":
      return { speaker, ...comments(room) };
    case "weigh":
      return line(
        willing === "yes"
          ? "想试试这件事其实你心里已经很清楚了。咱们不摊大饼，只看你还拿不准的那一处：你最想先弄清什么？"
          : "别把两种念头揉成一团，咱们轻轻分开看：哪一点在拉着你想去，哪一点又在让你心里发沉？从最在意的一头说起。",
      );
    case "fear":
      return line(
        willing === "yes"
          ? "嗯，听得出来你是真想试试的。一想到真要迈出那一步，最让你心里打鼓的是哪一件事？"
          : "嗯，换作谁走到这儿都会有点发怵。最让你绷紧神经的是哪一刻？",
      );
    case "obstacle": {
      const concern = correctedConcern(text);
      return line(
        concern && barrier === "other"
          ? `原来你在意的是「${concern}」。我听清了。`
          : offers[barrier ?? "other"],
      );
    }
    case "encourage": {
      const optional =
        barrier === "ride"
          ? "晚上怎么回家这件事，只要你想，咱们随时可以单独慢慢想个稳妥办法。"
          : barrier === "budget"
            ? "开销的事不用现在扛着，等你想聊时我再陪你一笔一笔看。"
            : barrier === "time"
              ? "时间怎么腾出来，等你想聊时咱们再一块儿琢磨。"
              : "";
      return line(cheers[speaker] + optional);
    }
    case "act":
      return line(steps[barrier ?? "other"]);
    case "rehearse":
      return line(
        barrier === "asking"
          ? "好，我坐这儿当那个听你说话的人。你可以试着先说一句：「刚才那一步我没听清，能再说一遍吗？」"
          : "好，我在听，不打断你。你可以先把最想说出口的那一句，轻轻念一遍试试。",
      );
    case "listen":
      return line(
        turn.uncertain
          ? "说不上来太正常了，情绪本来就不一定有名字。就这么在窗边坐会儿，不用急着给它找理由。"
          : /累|疲惫|没力气/.test(text)
            ? "听起来你已经撑了好久、花了不少力气。在这张桌边，不用把话说得多周全，靠一会儿就行。"
            : /选择|纠结|拿不定|犹豫/.test(text)
              ? "嗯，两边都挂着你在意的东西，当然不好舍。我就坐这儿听着，绝不催你下结论。"
              : "好，你说，我就在这儿听着。不用把心里话整理成一道等着解的题。",
      );
    case "quiet":
      return line(
        /晚安|睡/.test(text) ? "晚安，早点歇着。窗边的小灯明天还为你亮着，今天就聊到这儿。" : "好，去歇会儿吧，这句不用回。想说话时再推门进来。",
      );
    case "summary": {
      if (barrier === "ride")
        return line("你最挂心的是晚了还能不能安稳回家。这一点还没踏实，咱们就先记到这儿，不急着往下压。");
      if (barrier === "asking")
        return line("卡住你的，是没听清时怎么再开口问一遍。咱们先稳稳停在这里，哪天想练了随时叫我。");
      if (willing === "yes") return line("想试一试，是你自己听见的心意。剩下的细枝末节，不用逼着今天一口气定完。");
      return line(
        room.result?.controlCard && !room.conversation
          ? room.result.controlCard.oneLineTakeaway
          : "咱们就轻轻停在你刚才说到的地方。不用为了凑一个收尾，硬替你写下结论。",
      );
    }
    case "ack":
      return line(/谢谢|嗯|好/.test(text) ? "嗯，我一直在呢。" : "我坐这儿听着呢，不用打草稿，想到哪一句就从哪一句说起。");
  }
}
