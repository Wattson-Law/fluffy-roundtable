import type { Speaker, QuoteRef } from "@/types";
import type { Room } from "./companion";
import { correctedConcern, isNegativeEmotion, toldTheStory } from "./turn-intent.ts";
import type { ReadingOfTurn, TurnContext, TurnEmotion } from "./turn-intent";
import type { TableReading } from "./table-reading";
import { selectComment } from "./reading-evidence.ts";
import { emotionStickerFor, type StickerId } from "./sticker-pack.ts";
import { recommendPicksForTurn, digestForReadingTitle, type CompanionPickRef } from "./companion-picks.ts";

type Reply = {
  speaker: Speaker;
  text: string;
  quoteRef?: QuoteRef;
  sticker?: StickerId;
  emotion?: TurnEmotion;
  /** 看山递出的真实知乎帖子，前端渲染成可点击卡片。 */
  recommendations?: CompanionPickRef[];
  /** 离线公开版的多宠接力：第 1 条立刻落位，其余由前端错峰冒泡。 */
  replies?: Reply[];
};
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
      reason: `作者正文 · ${pinned ? "你的书签" : "本篇摘录"}`,
    },
  };
}
function comments(room: Room): Omit<Reply, "speaker"> {
  const row = room.context.at(-1);
  if (row?.origin === "sample" && !row.comments.length)
    return {
      text: "这篇还没有留言。要不，你来做第一个说说看的人？",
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
// 结伙护短接力（离线公开版精品剧本）：
// R1 只抛结果没讲经过 → 摇摇护短出气 + 圆咕自然追问经过 + 看山真实知乎荐帖；
// R2 讲清经过或追问办法 → 摇摇/糯糯撑腰接住 + 圆咕直接拆局给明天能用的实招。
function dramaRelay(
  room: Room,
  text: string,
  emotion: TurnEmotion,
  wantStep: boolean,
): Reply[] | undefined {
  const userTurns = room.turns.filter((t) => t.speaker === "user").slice(-3);
  const recent = userTurns.map((t) => t.text).join(" ");
  const ctx = `${text} ${recent}`;
  const story = wantStep || toldTheStory(text) || userTurns.some((t) => toldTheStory(t.text));
  const picks = recommendPicksForTurn(
    [...userTurns, { speaker: "user", text }],
    emotion,
    room.context.at(-1)?.title,
  );
  const beat = (speaker: Speaker, line: string): Reply => ({
    speaker,
    text: line,
    emotion,
    sticker: emotionStickerFor(speaker, emotion)?.id,
  });
  // 看山：有真实帖子才顺口荐帖（卡片随回复挂载）；没有就像靠谱老友暖心收口。
  const kanshanBeat = (withPosts: string, withoutPosts: string): Reply => ({
    ...beat("kanshan", picks.length ? withPosts : withoutPosts),
    ...(picks.length ? { recommendations: picks } : {}),
  });
  const workplace = /老板|领导|甲方|当众|被骂|挨骂|训了|甩锅|背锅|骂我/.test(ctx);
  if (emotion === "betrayed") {
    return story
      ? [
          beat("shiba", "你才不傻！掏心窝子不是错，错的是那个原样告状的人。"),
          beat("purr_cat", "被信任的人背刺，还要反过来怀疑自己，这委屈我接住了。"),
          beat("owl", "（按住摇摇）坐下。明天起把吐槽分级，下次先小试一句，看她接不接得住再掏心。"),
        ]
      : [
          beat("shiba", "被朋友背刺？摇摇先站你这边！掏心窝子不是错，错的是辜负你的人。"),
          beat("owl", "等等，到底发生什么了？她是怎么背刺你的？讲讲经过，我帮你拆。"),
          kanshanBeat(
            "别一个人憋着，我在知乎给你找了几篇相关的帖子推荐，里面有过来人讲被朋友背叛后怎么走出来的，点下面咱一起读。",
            "别一个人憋着，心里那份凉不用急着整理成道理，我们都在。",
          ),
        ];
  }
  if (emotion === "heartbreak") {
    return story
      ? wantStep
        ? [
            beat("shiba", "你一点都不作！想要被认真回应，本来就是应该的。"),
            beat("purr_cat", "发一大段只换来一个嗯，会怀疑自己是不是太作，这心疼我接住了。"),
            beat("owl", "明天试试直接说需求：「我发这些是想你多回两句」，看他接不接，比猜爱不爱清楚。"),
          ]
        : [
            beat("shiba", "你一点都不作！想要被认真回应，本来就是应该的。"),
            beat("purr_cat", "你攒了一大段话递过去，只接到一个嗯，那落差真的扎心。"),
            beat("owl", "（推眼镜）明天起看行为：他会不会主动找你、记不记得你说的事，比一个嗯准。"),
          ]
      : [
          beat("shiba", "感情里受委屈了？摇摇先站你这边，想要被认真回应本来就是应该的！"),
          beat("owl", "等等，到底发生什么了？是他回消息敷衍，还是为什么事吵起来了？讲讲经过，我帮你拆。"),
          kanshanBeat(
            "别一个人憋着，我在知乎给你找了几篇相关的帖子推荐，里面有过来人聊对象变冷淡、消息敷衍怎么办的，点下面咱一起读。",
            "别一个人憋着，心里堵着的那块不用急着整理成道理，我们都在。",
          ),
        ];
  }
  if (emotion === "angry" && workplace) {
    return story
      ? [
          beat("shiba", "别一个人扛，摇摇陪你把这事捋直，甩锅甩不到你头上！"),
          beat("purr_cat", "被老板骂的那口气还没顺吧？不用逼自己马上想通，我陪你缓一缓。"),
          beat("owl", "明天先把那件事的时间线写下来，开会前发群里留痕，下次甩锅就有据可查。"),
        ]
      : [
          beat("shiba", "被老板骂了？摇摇先替你炸毛！挨骂不等于你差劲，这口气我替你出。"),
          beat("owl", "等等，到底因为啥骂你？是他临时改需求甩锅，还是当众拿你撒气？讲讲经过，我帮你拆！"),
          kanshanBeat(
            "别一个人憋着，我在知乎给你找了几篇相关的帖子推荐，里面有过来人怎么应对领导甩锅的回答，点下面咱一起读。",
            "别一个人憋着，这口气我们陪你出，想从哪句说起都行。",
          ),
        ];
  }
  if (emotion === "angry") {
    return story
      ? [
          beat("shiba", "别一个人硬扛，摇摇陪你把心里那团乱麻捋直。"),
          beat("purr_cat", "你说好烦，那团火还没散吧？我陪你坐会儿，不用急着整理成道理。"),
          beat("owl", "（推眼镜）先把烦的那件事写下来，拆成能动的和动不了的，能动的明天先动一小步。"),
        ]
      : [
          beat("shiba", "烦就烦，破防就破防，摇摇陪你骂两句，不用憋着！"),
          beat("purr_cat", "你说好烦，那团火还没散吧？我陪你坐会儿。"),
          beat("owl", "等等，到底啥事这么烦？讲讲经过，我帮你拆。"),
        ];
  }
  // 通用委屈 / 心情不好 / 焦虑内耗。
  return story
    ? [
        beat("shiba", "别一个人硬扛，摇摇陪你把心里那团乱麻捋直。"),
        beat("purr_cat", "心里堵着的那块不用急着整理成道理，那口气还没顺，我陪你缓一缓。"),
        beat("owl", "明天先挑一件十分钟就能做完的小事动手，把烦心事拆成能动的和动不了的，能动的先动一步。"),
      ]
    : [
        beat("shiba", "谁给你气受了？摇摇先站你这边，这委屈不该你一个人咽。"),
        beat("owl", "等等，到底发生什么了？是工作上受了委屈，还是心里攒了太多没处说？讲讲经过，我帮你拆。"),
        kanshanBeat(
          "别一个人憋着，我在知乎给你找了几篇相关的帖子推荐，里面有过来人讲怎么走出焦虑内耗的，点下面咱一起读。",
          "别一个人憋着，心里堵着的那块不用急着整理成道理，我们都在。",
        ),
      ];
}

// ---------------------------------------------------------------------------
// 离线公开版「文章提问直接解答」：读者在读某篇知乎话题时提出具体问题，
// 2～3 只小动物结合真实回答干货直接答出做法/安全性/分辨办法与自己的鲜明立场。
// 好奇追问的摇摇/糯糯排第一，懂行的圆咕/看山排最后把干货答完落地；
// 读者问「你们怎么看」时京东剧本出 3 宠接力：谁被点名，下一条就是谁接话，最后一条不点名缺席宠物；
// 绝不反问甩锅给读者，最后一条永远是有信息量的陈述句，不留悬空问题。
// ---------------------------------------------------------------------------
const readingQuestionCue =
  /为什么|为何|做法|怎么|怎样|真的吗|靠谱|是不是|有没有|能不能|会不会|多少|多大|了吗|真假|真实性|占不占理|占理|值不值|吓人|可怕|有毒|有害|安全|致癌|吗[？?。！!\s]*$/;

type ReadingBeat = { speaker: Speaker; text: string; sticker: StickerId };
/** 热榜话题精品直答剧本（提炼自快照真实高赞回答），按标题线索命中；避风塘另分安全担忧档。 */
const readingAnswerScripts: [RegExp, (text: string) => ReadingBeat[]][] = [
  [
    /避风塘/,
    (text) =>
      /吓人|可怕|有毒|有害|安全|致癌|怕/.test(text)
        ? [
            { speaker: "purr_cat", sticker: "nuonuo_listen", text: "味精这词听着是有点吓人，我尾巴都竖起来了。到底安不安全、怎么分辨，圆咕你查过，快说说。" },
            { speaker: "owl", sticker: "yuangu_curious", text: "我查过营养师的答案：味精就是谷氨酸钠，115℃煮三小时只有0.014%变成焦谷氨酸钠，而它本身无毒；油炸170～200℃只会让它失水发苦沉底，炸不成酥。分辨也简单：正宗金沙是蒜酥加面包糠，颗粒有纤维、蒜香冲鼻；廉价版靠蒜香粉，配料表味精排第一。放心吃蒜香，别被带货视频吓住。" },
          ]
        : [
            { speaker: "shiba", sticker: "yaoyao_curious", text: "我啃过那么多盘，那口酥香是炸蒜给的，味精顶多帮着提鲜。圆咕你翻过做法，说说！" },
            { speaker: "owl", sticker: "yuangu_curious", text: "我翻了这题的高赞回答：正宗避风塘靠金银蒜酥、豆豉、干辣椒配面包糠起酥，蒜香豆豉香才是灵魂；味精没淀粉没蛋白，高温只会焦苦沉底，根本炸不成金沙，顶多出锅前抖一点提鲜。说全是味精炸的是营销号带货的吓人话。" },
          ],
  ],
  [
    /DeepSeek|昇腾/,
    () => [
      { speaker: "shiba", sticker: "yaoyao_curious", text: "国产卡真能按最高标准跑 AI 了？差多少、能不能赚钱，圆咕你算过账，摊开说说！" },
      { speaker: "owl", sticker: "yuangu_curious", text: "我翻过高赞实测：同样条件下昇腾单卡吞吐7409对英伟达17840，单流137.9对238.9，每卡时收入17.6对47.5美元；追平100块英伟达要约241块昇腾。用户体感不大，企业账差2.4倍。开源把工程能力搬过去是真进步，但能不能持续进化、自己造血才是关键。" },
    ],
  ],
  [
    /黄渤|横店/,
    () => [
      { speaker: "shiba", sticker: "yaoyao_curious", text: "黄渤真没戏拍了？那横店小演员咋办，圆咕你拆过这题，说说！" },
      { speaker: "owl", sticker: "yuangu_curious", text: "两回事：黄渤每周还有好几个本子，推掉九成片约，是挑不到好戏的主动选择；横店是剧组不敢投中成本项目，底层真没活干。群演纯劳务27～40万，AI生成不超20万，背景板群演先被替代。别把头部挑食和底层命运混成一锅失业时代。" },
    ],
  ],
  [
    /RTX\s*5090|转转/,
    () => [
      { speaker: "shiba", sticker: "yaoyao_curious", text: "道个歉就能挽回信任？我卖二手也怕被刀，圆咕你扒过这事的底，说说！" },
      { speaker: "owl", sticker: "yuangu_curious", text: "我翻过实测：5090现场原始报价8888，后期配音抬到13500，同期二手成交超2万；道歉信把压价说成行情疏忽，道歉含量几乎为零。转转是58嫡系，虚高引流、到货压价是惯用套路。卖前先查同型号真实成交价，比完再出手。" },
    ],
  ],
  [
    /大闹天宫|猴哥/,
    () => [
      { speaker: "shiba", sticker: "yaoyao_curious", text: "俺老孙凭啥不占理？说好的齐天大圣转头给弼马温，这不耍猴吗！圆咕你把两派的账摊开。" },
      { speaker: "owl", sticker: "yuangu_curious", text: "高分两派：5192赞站原作，吴承恩自己写猴子道歉赎罪，硬塑造成全程正义，后期和天庭称兄道弟就圆不回来；844赞拆元规则，天条凭什么就是理，按拳头大有理的真规则天庭先出尔反尔。占不占理，先看拿谁的尺子量。" },
    ],
  ],
  [
    /京东.*外卖|外卖.*京东/,
    // V3.6：读者问「你们怎么看／大家怎么看／都说说」→ 3 宠接力，摇摇点名糯糯后由糯糯亲自接话收尾，
    // 点名必有回音；具体提问仍走 2 宠直答。收尾不喊本轮没出场的看山。
    (text) =>
      /你们怎么看|大家怎么看|都说说/.test(text)
        ? [
            { speaker: "owl", sticker: "yuangu_smirk", text: "外卖是存量红海，只认价格，烧钱买不来忠诚。京东烧500亿份额才5%，7FRESH、京喜拼拼一年就凉的老底还在——缺的不是钱，是把钱花对地方的能力。" },
            { speaker: "shiba", sticker: "yaoyao_curious", text: "糯糯你看他这账算得多冷，可美团先打上门，京东这500亿是拿肉换口气，不全是白烧。" },
            { speaker: "purr_cat", sticker: "nuonuo_listen", text: "我倒是替咱们点外卖的捏把汗——巨头打架撒补贴听着热闹，最后羊毛还不是从哪儿找补回来，先把眼前优惠薅到手再说。" },
          ]
        : [
            { speaker: "shiba", sticker: "yaoyao_curious", text: "500亿才换5%份额，这钱烧得值不值？圆咕你翻过两边的账，说说！" },
            { speaker: "owl", sticker: "yuangu_curious", text: "外卖是存量红海，只认价格，烧钱买不来忠诚。一派说自伤八百杀敌一千，吓退美团也算赢；另一派翻出7FRESH、京喜拼拼一年就凉的老底——京东缺的不是钱，是把钱花对地方的能力。" },
          ],
  ],
  [
    /科研城市|自然指数/,
    () => [
      { speaker: "shiba", sticker: "yaoyao_curious", text: "十强占六席，听着真提气！可这榜单到底量的是啥，圆咕你查过，说说！" },
      { speaker: "owl", sticker: "yuangu_curious", text: "自然指数只数145本顶尖期刊的论文份额，比的是产出排面：北京连续十年霸榜，人口多大学集中数量自然赢。但论文份额和从0到1的原创是两回事，欧美在生物医药产业化还攥着优势。提气可以，别把排面当全部实力。" },
    ],
  ],
  [
    /国补/,
    () => [
      { speaker: "shiba", sticker: "yaoyao_curious", text: "27年国补真要全取消？我还等着换电脑呢，圆咕你查过消息，给个准话！" },
      { speaker: "owl", sticker: "yuangu_curious", text: "不是取消，是转形式：从补价格改成税收优惠、贷款贴息和区域补贴。内存涨价把售价顶高了，手机三季度出货降15.2%，再补像替涨价背书；七成补贴销量是提前挪的需求。买前记真实价位，看穿先涨后补再下手。" },
    ],
  ],
];

/** 取干货摘要的前几句完整话（句界截断），供池内非精品话题的通用直答收尾。 */
function digestCore(digest: string, cap: number): string {
  let out = "";
  for (const s of digest.split(/(?<=[。！？])/u).filter(Boolean)) {
    if (out && [...(out + s)].length > cap) break;
    out += s;
    if ([...out].length >= cap) break;
  }
  return out || [...digest].slice(0, cap).join("");
}

function readingAnswerRelay(text: string, reading: TableReading): Reply[] | undefined {
  if (!readingQuestionCue.test(text)) return undefined;
  const beats = readingAnswerScripts.find(([re]) => re.test(reading.title))?.[1](text);
  if (beats) return beats.map((b) => ({ ...b }));
  // 池内但没有精品剧本的话题：用真实回答干货摘要做通用直答，物理缺省不硬编。
  const digest = digestForReadingTitle(reading.title);
  if (!digest) return undefined;
  return [
    { speaker: "shiba", sticker: "yaoyao_curious", text: "这题到底怎么回事？圆咕你刚翻完这帖的高赞回答，给个准话！" },
    { speaker: "owl", sticker: "yuangu_curious", text: `我翻完这题的高赞回答，关键干货是：${digestCore(digest, 100)}先按这些事实读，别被标题带着走。` },
  ];
}

export function replyToTurn(room: Room, text: string, turn: ReadingOfTurn, reading?: TableReading | null): Reply {
  const { need, willing, barrier } = turn.next,
    speaker = turn.named ?? byNeed[need];
  const line = (text: string): Reply => ({ speaker, text });
  // 负面爆点轮：多宠接力护短，绝不落到单句敷衍安抚。
  if (
    isNegativeEmotion(turn.emotion) &&
    need !== "article" &&
    need !== "comments" &&
    need !== "quiet"
  ) {
    const relay = dramaRelay(room, text, turn.emotion, need === "act");
    if (relay) return { ...relay[0], replies: relay };
  }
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
      if (reading) {
        // 文章页具体提问：2 宠直接答干货与立场（非负面情绪轮），绝不反问甩锅给读者。
        if (!isNegativeEmotion(turn.emotion)) {
          const relay = readingAnswerRelay(text, reading);
          if (relay) return { ...relay[0], replies: relay };
        }
        const thought = text.replace(/^我(?:觉得|认为|看)/, "").replace(/[，。！？\s]+$/u, "").slice(0, 60);
        if (/剧本/.test(text) && /戏|影视|电影|演员/.test(reading.title))
          return line("剧本悬不悬，我会看角色做选择时像不像个活人。演员能把一句话演真，却补不上人物为什么非这么做。你最近是被哪场戏劝退的？");
        return line(`你提到「${thought}」，这和答主的「${reading.excerpt.slice(0, 32)}」放在一起读，哪一点最能印证你的判断？`);
      }
      return line(/谢谢|嗯|好/.test(text) ? "嗯，我一直在呢。" : "我坐这儿听着呢，不用打草稿，想到哪一句就从哪一句说起。");
  }
}
