import type { CatBadgeTheme, DialogueLine, RoundtableMode, ReadingTrailItem, RoundtableResult, ZhihuItem } from "@/types";

/** Original, explicitly local reading material. No votes, scraped comments or external claims. */
type Sheet = {
  slug: string; category: string; title: string; paragraphs: string[]; quote: string; takeaway: string; action: string;
  mode: RoundtableMode; otherSlug: string; catBadgeTheme: CatBadgeTheme; catBadgeName: string;
  opening: string; evidence: string; dog: string; bridge?: string; close: string;
};
const sheets: Sheet[] = [
  {
    slug: "weekend-notebook", category: "阅读与写作",
    otherSlug: "two-bookmarks",
    mode: "topic_digest",
    catBadgeTheme: "compass_orange",
    catBadgeName: "夹着书签的橘猫",
    opening: "这页我也跟着翻到了。书合上之后，哪怕只有一小个没写完的问题留在心里，也值得慢慢讲给我听。",
    evidence: "呼噜猫先听着，我把原句夹在这里。这是作者自己收拾书桌时的经历，不是给所有人的标准作业。",
    dog: "我凑近看啦，这本试读册没带评论区，就不替别人编感想啦——不过同册里还有另一种留书签的读法，我顺手夹在下面，你哪天有兴致再翻。",
    close: "我把这件小事写成了一张手写卡，收不收进手账，完全由你。",
    title: "一页笔记，什么时候才算读完？",
    paragraphs: [
      "周六收拾桌子，我从书里抖出来三张便签。第一张抄了一整段话，第二张画了满页箭头。最后那张只有铅笔写的一行字：下次翻到这一页，我想记起哪一件事？",
      "有一张纸留下了作者说过的话，另一张留下了我读到这里时的问题。我原以为笔记越多，读得越深。可是当我把书合上，能让我重新找到这一页的，反倒是那个没有写完的问题。",
      "后来我在窗沿放了一只浅碟，专门放没有写完的便签。它不是待办清单：有的纸会在第二天被翻回来，有的过了一个月还是空着。哪一张值得继续，不需要在读完那天决定。",
    ],
    quote: "最后那张只有铅笔写的一行字：下次翻到这一页，我想记起哪一件事？",
    takeaway: "笔记也可以留下一个问题，不一定要把原文抄完。",
    action: "在纸角写下一个下次想翻回来的问题。",
  },
  {
    slug: "two-bookmarks", category: "阅读与写作",
    otherSlug: "weekend-notebook",
    mode: "topic_digest",
    catBadgeTheme: "compass_orange",
    catBadgeName: "夹着书签的橘猫",
    opening: "两张颜色不同的书签，一绿一蓝夹在页边，看着就很安心。有哪一句让你想再停下来想想，我都陪着。",
    evidence: "我把那句页边笔记夹在下面了。把有画面的经历和大结论分开看，本来就是最踏实的读法。",
    dog: "这本试读册没带评论区，我可不替别人瞎编感受——不过同册还有一篇写「一页笔记什么时候才算读完」的，跟你的蓝书签挺搭，先摆下面啦。",
    close: "我把这件三分钟小事抄在了卡片上，今天收不收进手账，由你拍板。",
    title: "两张书签，留下两种读法",
    paragraphs: [
      "同一本散文集里，我夹了两张颜色不同的书签。绿的那张夹在我同意的地方，蓝的那张夹在我想再想想的地方。这样，下次翻书就不会只碰到自己已经相信的话。",
      "绿书签那页让我记住了一个具体画面：雨停后，窗台上的水先从一角退去。蓝书签的那页却没有画面，只有一个很大的结论。我在页边写的是：作者从哪件小事走到了这里？",
      "吃完晚饭回来，我把蓝书签往前挪了两页。原来我漏读了一段背景。书签挪了位置，我的看法也跟着挪了一点。两张纸都没给出标准答案，但它们让我知道自己下一次想看哪里。",
    ],
    quote: "我在页边写的是：作者从哪件小事走到了这里？",
    takeaway: "保留不同意的那一页，也是在认真阅读。",
    action: "给一句想核对的话夹张书签，往前找一段背景。",
  },
  {
    slug: "late-night-scroll", category: "日常生活",
    otherSlug: "two-bookmarks",
    mode: "anti_anxiety",
    title: "凌晨一点刷完十篇「同龄人都在突破」，越看越慌怎么办？",
    paragraphs: [
      "昨晚快一点，我原本只想查一个小问题，结果顺着推荐一连刷了十篇「二十几岁年薪翻倍」「三个月零基础转行成功」。每翻完一篇，手机屏幕越亮，心里反而越像被什么压着。",
      "关掉屏幕躺下时我突然意识到，那些帖子大多把三年的弯路缩成了三行字，结尾还不忘留一句「私信领路线图」。它们讲的不是我的时间表，却悄悄接管了我今晚的心跳。",
      "后来我把手机扣在床头，在纸边只写了一句：明早醒来，我真正想弄清的一件小事是什么？写完那行字，心里那股急着追赶谁的劲，才慢慢松下来。",
    ],
    quote: "它们讲的不是我的时间表，却悄悄接管了我今晚的心跳。",
    takeaway: "刷完越看越慌，往往是因为别人的高光剪辑接管了你的时间表——不是你真的落后了。",
    action: "今晚把手机反扣三分钟，只写下一件明天醒来你想替自己弄清的小事。",
    catBadgeTheme: "cocoa_ragdoll",
    catBadgeName: "陪你熬过深夜的布偶猫",
    opening: "凌晨一点对着亮晃晃的屏幕，越翻心里越发紧，那种感觉我懂。先别急着责怪自己，坐到窗边喘口气，椅子一直给你暖着。",
    evidence: "呼噜猫先陪你坐着，我把原句摊开看了一眼。把三年弯路压成三行字，再留一个私信钩子，这是在贩卖进度条，不是在回答你的处境。",
    dog: "就是嘛！拿别人剪出来的三行高光，来量你一整年的踏实日子，谁看谁不慌呀！这本试读册没带评论区，我不替别人瞎编，同册有篇教人把不同声音分开夹书签的，先放下面。",
    bridge: "好啦好啦，别把尾巴都气蓬了～你看，人家心里那口气已经松下来一点了。",
    close: "别人的时间表听听就好，今晚不用急着追赶任何人。我把这件三分钟能做的小事写成卡片，要不要收进手账，由你拍板。",
  },
  {
    slug: "first-interview", category: "职场", otherSlug: "late-night-scroll", mode: "topic_digest",
    title: "第一份工作的面试，要不要去试一试？",
    paragraphs: [
      "面试通知跳出来时，我先查了末班车。地图说，从那家公司走到车站要十二分钟。我把它记在纸上，又打开收藏夹，想看看别人怎么选第一份工作。",
      "一篇说新人要挑能学东西的地方，另一篇说住得近比什么都重要。我来回翻了几遍，才发现他们回答的不是同一个问题。那十二分钟倒是真的，至于通常几点下班，我还没问过。",
      "第二天我还是去了。面试快结束时，我问带我的那位同事：昨天你几点离开这里？我没有当场决定要不要来；那天想做的，只是把一个具体的问题问出口。",
    ],
    quote: "那天想做的，只是把一个具体的问题问出口。",
    opening: "我也看到那张记着末班车的纸了。翻那么多经验帖，倒是这十二分钟最实在。",
    evidence: "作者说的是自己去面试前的一次犹豫。文里没给出公司的下班时间，也没说最后接不接受这份工作。",
    dog: "面试和答应入职，是两件事。我愿意陪你想想，见面时最想问清哪一件。",
    close: "今天不必把后面的事也决定好。",
    takeaway: "去问一个问题，不等于已经做了选择。", action: "如果你也有个问题没问过，先把它写在纸上。",
    catBadgeTheme: "compass_orange", catBadgeName: "陪你等车的橘猫",
  },
];
export const sampleItems: (ZhihuItem & { category: string })[] = sheets.map((s) => ({
  origin: "sample",
  id: s.slug,
  category: s.category,
  url: `/?sample=${s.slug}`,
  title: s.title,
  contentText: s.paragraphs.join("\n\n"),
  author: "伴读编辑室",
  authoritylevel: 0,
  voteUpCount: 0,
  commentCount: 0,
  comments: [],
}));
export function sampleRound(context: ReadingTrailItem[]): RoundtableResult {
  const target = context.at(-1);
  const s = sheets.find((sheet) => sheet.slug === target?.id);
  if (!target || !s || context.some((t) => t.origin !== "sample")) throw Error("Unknown sample");
  const other = sampleItems.find((item) => item.id === s.otherSlug)!;
  return {
    mode: s.mode,
    topicTitle: s.title,
    radar: {
      drynessScore: 0,
      anxietyScore: 0,
      adRiskScore: 0,
      summaryTag: "本地编辑试读 · 无网络检索",
    },
    dialogues: [
      {
        speaker: "purr_cat",
        mood: "warm",
        text: s.opening,
      },
      {
        speaker: "owl",
        mood: "glasses",
        text: s.evidence,
        quoteRef: {
          sourceTag: `READ_${context.length - 1}`,
          excerpt: s.quote,
          sourceTitle: s.title,
          sourceAuthor: target.author,
          sourceUrl: target.url,
          reason: "试读原文 · 逐字摘录",
        },
      },
      {
        speaker: "shiba",
        mood: s.bridge ? "angry_protect" : "happy",
        text: s.dog,
      },
      ...(s.bridge ? [{ speaker: "purr_cat", mood: "happy", text: s.bridge } satisfies DialogueLine] : []),
      {
        speaker: "kanshan",
        mood: "calm",
        text: s.mode === "topic_digest" ? `${s.takeaway} ${s.close}` : s.close,
      },
    ],
    curatedSources: [
      {
        title: other.title,
        author: other.author,
        url: other.url,
        voteUpCount: 0,
        authoritylevel: 0,
        excerpt: other.contentText.slice(0, 60),
        why: "同册另一篇试读 · 不是线上检索结果",
      },
    ],
    controlCard: {
      oneLineTakeaway: s.takeaway,
      microAction: s.action,
      catBadgeTheme: s.catBadgeTheme,
      catBadgeName: s.catBadgeName,
    },
    meta: {
      llmUsed: false,
      degraded: false,
      trailCount: context.length,
      note: "本地试读，不调用知乎或模型",
    },
  };
}
