import type { CatBadgeTheme, DialogueLine, HotItem, RoundtableMode, ReadingTrailItem, RoundtableResult, ZhihuItem } from "@/types";

/** Original editorial short reads. Ranked conversations below are a separate authored collection. */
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
    evidence: "糯糯先听着，我把原句夹在这里。这是作者自己收拾书桌时的经历，不是给所有人的标准作业。",
    dog: "还有个人专挑不同意的句子夹蓝书签。两个人留的记号不一样，翻回去时倒都认得路。",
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
    dog: "我惦记的是那张没写完的便签。它和这枚蓝书签挺搭，好像都在说：这页我还会回来。",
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
    evidence: "糯糯先陪你坐着，我把原句摊开看了一眼。把三年弯路压成三行字，再留一个私信钩子，这是在贩卖进度条，不是在回答你的处境。",
    dog: "就是嘛！拿别人剪出来的三行高光，来量你一整年的踏实日子，谁看谁不慌呀！那两张颜色不同的书签，我也替你带来了。",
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
// Original conversations for the window-seat community, not imported platform activity.
function answer(id: string, author: string, title: string, voteUpCount: number, commentCount: number,
  paragraphs: string[], comments: string[]): ZhihuItem {
  return { origin: "sample", id, author, title, voteUpCount, commentCount, authoritylevel: 0,
    url: `/?sample=${id}`, contentText: paragraphs.join("\n\n"), comments };
}
const threads = [
  { id: "interview", title: "第一份工作的面试，要不要去试一试？", tag: "职场", summary: "一张末班车时刻表，一通十五分钟的电话。两个人用了不同的办法，弄清同一份邀约值不值得去。", answers: [
    answer("interview-last-bus", "阿简", "先去见见那个以后要带你的人", 786, 42, [
      "收到第一封面试邀请，我研究了一晚上怎么回答缺点，倒是我爸问了个我没准备的问题：加完班，你怎么回来？我把末班车时间抄在手心里，第二天带去了。",
      "面试我的组长听完，给我看了他们上周的排班表。有两天赶不上末班车，但能调晚第二天的打卡时间。她还顺手画了另一条公交线。我发现自己想知道的，其实不是标准下班时间，而是遇到麻烦时，这里有没有人愿意跟我商量。",
      "那天我没当场答应。回到车站，我站在路灯底下把手洗干净了。下次再去见谁，我还是会带一个只有对方才能回答的问题。"], ["问排班比问‘忙不忙’有用多了。", "我那时最想见的也是直接带我的人。"]),
    answer("interview-phone", "北门小许", "不是每场面试都值得请半天假", 513, 26, ["我在实习时请半天假要扣钱。对方约我跨城面试，我回了封邮件：能不能先通十五分钟电话？", "聊到第十分钟，才知道岗位一半时间要跑门店。我晕长途车，这件事准备多少套面试题也改变不了。我们就在电话里道了谢。省下的那个下午，我把另一份作品集改完了。"], ["原来电话也可以是第一轮双向了解。", "跑门店这一点，光看职位名称真猜不到。"])] },
  { id: "scroll", title: "凌晨一点，越刷同龄人的好消息越慌，怎么办？", tag: "日常", summary: "手机里的三行好消息，可能省掉了三年的日子。深夜里，有人关掉屏幕，也有人给老朋友写了封信。", answers: [
    answer("scroll-morning", "薄荷冰", "我把那条好消息留到了早上", 648, 34, ["一点十五分，我在收藏夹里新建了一个叫‘睡醒再看’的文件夹。关手机并没有让我立刻安心，只是终于能翻个身，不必再给下一条消息让位。", "第二天吃早饭，我发现最让我慌的那条是别人升职的合影。白天再看，我其实不想做他的工作。我想要的是下班时也有人来接我。这个愿望比升职小得多，也真得多。"], ["羡慕的有时是合影里的那个人。", "早餐时再看，感觉真的不一样。"]),
    answer("scroll-letter", "迟迟收信", "我去问了照片里的人", 392, 18, ["同学晒出新工作室的钥匙，我盯着看了好久，最后还是打了一句：恭喜呀，下回去给你搬花。她没回表情包，直接打来了电话。", "那把钥匙确实漂亮，屋顶也确实在漏水。周末我去帮她挪了三盆绿萝，我们蹲在地上分一碗凉皮。我还是羡慕她，只是不再觉得自己迟到了。"], ["漏水的屋顶和漂亮钥匙都是真的。", "想起好久没给朋友打电话了。"])] },
  { id: "notes", title: "一页笔记，什么时候才算读完？", tag: "阅读", summary: "书合上以后才是分歧的开始：有人留个问题，有人把一句话拿到菜市场试了一回。", answers: [
    answer("notes-margin", "纸角阿青", "留一行空白给下次来的自己", 482, 21, ["以前我喜欢用尺子画横线，一页抄得方方正正，就算完成。上个月搬家，拆开三本很漂亮的笔记，我竟然认不出哪几句话是当时的自己写的。", "现在我会在页尾留一行空白。有时隔了两周才补上：这一段让我想起外婆收拾针线盒。我知道下次能从哪里接着想，这本子就不是白记。"], ["抄得最工整的那本我也没再打开。", "那一行空白很像给自己留座。"]),
    answer("notes-market", "南街买菜", "能用一次，就已经还了书钱", 303, 13, ["读到‘先问发生了什么，再问为什么’，我没划线。隔天常去的菜摊没开，我差点跟邻居说老板不干了，话到嘴边想起了这句。", "后来才知道他女儿结婚，歇了三天。我回家在那页写了四个字：菜场，星期三。笔记给别人看可能挺莫名其妙，可我一看就知道自己在哪儿用过它。"], ["我也有这种只有本人能看懂的页码。", "‘菜场，星期三’比抄原文好记。"])] },
  { id: "career", title: "留在大厂转岗，还是趁早换赛道？", tag: "职场", summary: "想离开的是眼前的项目、每天的工种，还是那张通勤地图？不急着把三个问题答成一个。", answers: [
    answer("career-shadow", "木棉巷", "先借一个下午，看看别人的工位", 521, 29, ["我把想转岗的消息告诉做运营的同事，她喊我旁听周四的复盘。我以为她每天最花时间的是想选题，坐了半天，发现她在跟四个部门对一张退款表。", "我不讨厌对表，但我最想逃的恰好是反复拉人确认。那天以后我没再问‘运营好不好’，而是找另外两个人，分别问他们昨天最晚回的是哪封邮件。"], ["真正的岗位说明书是昨天的日历。", "我旁听过一次售后会，比宣讲具体。"]),
    answer("career-rent", "方方的饭盒", "先算我能承受几个月的犹豫", 337, 16, ["我转行前在饭桌上摊了张纸。房租、水电、给家里的钱，一项一项写。算完不是突然勇敢了，而是发现自己只够空三个月，不够空一年。", "所以我没裸辞，先用两个周六接了很小的活儿。第二单交完我仍然想做，才开始投简历。对我来说，慢一点恰好让我有底气挑。"], ["把家里的开销算进去很重要。", "两个周六比一整年的想象实在。"])] },
  { id: "rest", title: "下班后只想躺着，又觉得愧疚，怎么找回节奏？", tag: "生活", summary: "沙发上躺过的二十分钟，要不要交一份成绩单？从一盏落地灯和楼下的一碗面说起。", answers: [
    answer("rest-lamp", "灯芯绒", "我给沙发旁的灯换了个开关", 604, 37, ["有一阵子我躺着也累，因为目光所及全是没打勾的计划。周三回家，客厅灯坏了，我只开了沙发旁的落地灯。那一小圈黄光里没有书桌，我睡了二十分钟。", "后来我有意留着这个顺序：先开小灯，吃过饭再决定要不要开大灯。有时一晚上都没开。休息不是把时间赚回来，至少在我家，它就是不必决定下一件事。"], ["不必决定下一件事，说到我心里了。", "今晚试试不把电脑放沙发边。"]),
    answer("rest-noodles", "周三吃面", "我需要的不是跑五公里，是下楼", 276, 14, ["有人说累了就别动，这话大多数时候适合我，可有几天我越躺脑子越响。那晚冰箱空了，我只好穿着拖鞋去楼下吃面。", "等面的时候，老板在收遮雨棚，我搭了把手。回家路上我没变得多积极，倒是终于饿了，也困了。现在我会先问自己：是腿累，还是脑袋还卡在办公室？答案不一样，我就换种过法。"], ["我也是走到楼下才感觉下班了。", "这两个‘累’平时真分不清。"])] },
  { id: "hobby", title: "要不要把喜欢的事做成副业？", tag: "人生选择", summary: "一位给蛋糕明码标价，一位把相机留给散步。喜欢同一件事，也可以给它留不同的位置。", answers: [
    answer("hobby-cake", "杏仁小满", "接三单以后，再来谈梦想", 459, 23, ["朋友夸我的磅蛋糕好吃，我就开了三个名额。第一单烤得最漂亮，但找纸盒、约快递、解释常温能放多久，一共又花了两个钟头。", "第三单结束，我把这些时间都算进价钱，只保留周六取货。有人说贵，我反而松了口气。少接几单还愿意站在烤箱旁边等，这个价钱对我就是合适的。"], ["我做手工也总忘记算包装时间。", "限定周六取货这个办法真好。"]),
    answer("hobby-camera", "沿河散步", "我的相机不接单，也有用", 325, 17, ["我替朋友拍过一次生日宴。拍完大家都高兴，我回家才发现，整晚我都在等别人把脸转过来，连蛋糕是什么味道都不知道。", "现在朋友再约，我就说带一台傻瓜机，只拍一卷。上周我拍到爸爸弯腰系鞋带，照片有点糊。我很喜欢，没有客户要我重拍，这就是我想给摄影留的位置。"], ["不必重拍，好浪漫。", "我那张最喜欢的家庭照也糊了。"])] },
];
export const hotQuestions: HotItem[] = threads.map(({ id, title, summary, tag }) => ({ id, title, summary, tag, url: `/?topic=${id}` }));
export function answersFor(questionTitle: string): ZhihuItem[] {
  return threads.find(t => t.title === questionTitle)?.answers ?? [];
}
export const readingItems = [...sampleItems, ...threads.flatMap(t => t.answers)];
export function searchReading(term: string): ZhihuItem[] {
  const words = term.trim().toLocaleLowerCase().split(/\s+/);
  const matches = (value: string) => words.every(word => value.toLocaleLowerCase().includes(word));
  return [...sampleItems.filter(a => matches(`${a.title} ${a.contentText} ${a.author}`)),
    ...threads.flatMap(t => t.answers.filter(a => matches(`${t.title} ${t.tag} ${t.summary} ${a.title} ${a.author} ${a.contentText}`)))];
}

export function sampleRound(context: ReadingTrailItem[]): RoundtableResult {
  const target = context.at(-1);
  const thread = threads.find(t => t.answers.some(a => a.id === target?.id));
  const own = thread?.answers.find(a => a.id === target?.id);
  const sibling = thread?.answers.find(a => a !== own);
  const s = sheets.find((sheet) => sheet.slug === target?.id) ?? (own && sibling ? {
    mode: "topic_digest" as const, title: own.title, quote: own.contentText.split("。")[0] + "。",
    opening: `刚才读到${own.author}的《${own.title}》，你在哪儿多停了一会儿？`,
    evidence: `我把${own.author}自己的这段经历夹在这里。`, dog: `同一题里，${sibling.author}聊的是「${sibling.title}」。我们也可以翻过去看看。`,
    bridge: undefined, takeaway: own.title, close: "先把这一页留着。", action: "记下你也碰到过的一件小事。",
    catBadgeTheme: "compass_orange" as const, catBadgeName: "陪你翻书的橘猫", otherSlug: sibling.id,
  } : undefined);
  if (!target || !s || context.some((t) => t.origin !== "sample")) throw Error("Unknown sample");
  const other = readingItems.find((item) => item.id === s.otherSlug)!;
  return makeReadingRound(s, target, other, context.length);
}

export function makeReadingRound(s: Pick<Sheet, "mode" | "title" | "quote" | "opening" | "evidence" | "dog" | "bridge" | "close" | "takeaway" | "action" | "catBadgeTheme" | "catBadgeName">, target: ReadingTrailItem, other: Pick<ZhihuItem, "title" | "author" | "url" | "voteUpCount" | "authoritylevel" | "contentText">, count: number): RoundtableResult {
  return {
    mode: s.mode,
    topicTitle: s.title,
    radar: {
      drynessScore: 0,
      anxietyScore: 0,
      adRiskScore: 0,
      summaryTag: "窗边共读",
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
          sourceTag: `READ_${count - 1}`,
          excerpt: s.quote,
          sourceTitle: s.title,
          sourceAuthor: target.author,
          sourceUrl: target.url,
          reason: "原文摘录",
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
        voteUpCount: other.voteUpCount,
        authoritylevel: other.authoritylevel,
        excerpt: other.contentText.slice(0, 60),
        why: "",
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
      trailCount: count,
      note: "窗边共读",
    },
  };
}
