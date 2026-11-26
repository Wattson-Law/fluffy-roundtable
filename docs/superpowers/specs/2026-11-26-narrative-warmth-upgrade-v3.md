# 毛茸茸圆桌：第三轮叙事温情与陪伴感升级规范（v3）

- **目标仓库**：`D:\fluffy-roundtable`（严禁触碰任何其他目录）
- **美术与存档红线**：严禁删除、移动或覆盖 `assets/`、`docs/visual-target-v6.1/`、`public/` 下的既有美术资源。本轮不执行 `git commit` 或 `git push`。
- **端口约束**：严禁停止既有的 `3100` 端口进程。生产回归统一使用临时端口 `3124`，验收完成后仅停止 `3124` 端口的临时服务。
- **三条内容与真实性红线**：
  1. 绝不贬低知乎回答：`/(写得烂|写得差|毫无价值|没有价值|垃圾回答|质量差)/` 严禁出现。
  2. 呼噜猫首句零建议：`/(不过|但是|你可以|建议你|应该先|你应该|你最好|你得先|你必须|不妨先|试着去)/` 严禁出现。
  3. 绝不承诺剩余帖子全安全：`/(剩下的都没问题|其他都没问题)/` 严禁出现。
  4. 绝不编造知乎评论、赞同或 URL；本地编辑试读继续明示「本地试读」属性；离线 `/trial` ZIP 保持零网络请求、零 `localStorage` 访问。

---

## 一、角色声线恢复、同桌接话化学反应与兜底台词升级

### 1.1 `src/lib/fallback-engine.ts`

1. 新增小辅助函数 `titleCue(trail: ZhihuItem[]): string`：
   - 取 `trail.at(-1)?.title ?? ""`，去掉末尾 `[？?！!。，,、]+` 及多余空白，按字符切分截取前 18 个字（超出时直接截取或保留干净短语，不添加影响观感的省略号亦可）。若为空则返回 `""`。
2. `buildFallbackDialogues(trail, ext, mode)` 更新：
   - **呼噜猫开场（严守红线 2，零建议/零说教/零「不过」「但是」）**：
     - `mode === "anti_anxiety"`：
       ``刚陪你翻完这${CN[n] ?? n}篇，满屏都是催着人往前赶的声音。先喘口气吧，椅子给你暖着，心里发紧也没关系。``
     - `mode === "decision_debate"`：
       ``${cue ? `你刚才在「${cue}」这${CN[n] ?? n}篇之间来回看，我都跟着读了。` : `你刚才翻过的那${CN[n] ?? n}篇，我都跟着看了。`}两边都有让你放不下的地方，一时拿不定主意很正常。``
     - `mode === "topic_digest"`：
       ``你刚才那${CN[n] ?? n}篇我都跟着翻完了${cue ? `，尤其是「${cue}」` : ""}。有哪一句轻轻碰到了你，我都愿意坐这儿听。``
   - **考据猫头鹰拆解（承接呼噜猫，保持温柔客观）**：
     - `mode === "topic_digest"`：
       ``呼噜猫先听着，我帮你把这几篇的原句摊开对了一遍。${worst.j.verdict}把作者的原话和情绪分开看，心里会稳当很多。``
     - 其余模式：
       ``别怪自己看晕了，我把原句逐条对了一遍：不是你没看懂，是它们没在回答你的问题。${worst.j.verdict}``
   - **站外客观坐标（`EXT_0`）**：
     - ``顺手给你放一个站外的坐标在桌边，省得一直被帖子里的情绪牵着走。它不催你乐观，只帮你把参照系摆稳。``
   - **护短柴犬（保留热心护短感，不再被干瘪免责声明直接覆写；无评论时必须保留精确子串 `没有返回可核对的精选评论` 以满足 `companion.ts` `shapeRoles` 与 `verify_companion_api.mjs`）**：
     - `comment && comment.contrast`：
       ``${roast.length ? `听完我就替你抱不平，${roast.join("，")}——` : "等等，"}我也去评论区蹲了一条不一样的声音，把原话端上来给你作伴；这是一种亲身经历，不算所有人的结论。``
     - `comment && !comment.contrast`：
       ``我在评论区还翻到一条读者的补充，一起摆上桌给你多看一眼；这是读者自己的经历，不算作者的定论。``
     - `!comment && roast.length`：
       ``好家伙，${roast.join("，")}，怪不得把你看累了！我刚探头翻了一圈，这轮已读原帖没有返回可核对的精选评论，我不替别人硬编；这就去外面给你刨真走过路的人。``
     - `!comment && !roast.length`：
       ``别光闷头看这一边呀。我刚探头看了一圈，这轮已读原帖没有返回可核对的精选评论，我不替别人硬编；另外帮你找来的回答我单独摆在下面。``
   - **呼噜猫按住柴犬（3.5 互动衔接）**：
     - ``好啦好啦，护短护得尾巴都要翘起来了～快把你刚刨出来的东西端上来给人家看看。``
3. `buildShibaDeliver(sources, searchWord)`：
   - `sources.length > 0`：
     ``我换着「${searchWord}」又去翻了一圈，替你挑出这${CN[sources.length] ?? sources.length}篇。每篇为什么值得多看两眼我都写好了，想看直接点原帖。``
   - `sources.length === 0`：
     ``我换关键词帮你在外面转了一圈，暂时没碰到真正贴你处境的同路人，宁可留空也不给你硬凑。``
4. `buildKanshanClose(count, mode)`：
   - `base`：`count > 0 ? `上面这${n}篇离你今晚的处境更近一些，慢慢看也就十来分钟。` : `今晚的线索先替你理到这儿，剩下的不用急着一次想完。``
   - `tail`：`mode === "decision_debate" ? "不用逼自己今晚就定终身，先把下面这张小卡带在手边。" : "茶还温着，看完随时回来敲窗，我们四个都在。"`
5. `buildControlCard(...)`：
   - `oneLineTakeaway`：
     - `anti_anxiety`：`"刚才心里发乱，是因为这几篇本来就没在回答你此刻的处境——不是你不够努力，也不是你没看懂。"`
     - `decision_debate`：`"两边高赞吵得热火朝天，其实只是各人手里的前提不同；先守住你自己在意的那条底线，再往下选。"`
     - `topic_digest`：`"热闹底下往往是立场不同，不是事实打架；把时间线摊平，心里就亮堂大半了。"`
   - `microAction`：
     - `sources.length > 0`：`"今晚只做一件小事：挑上面第 1 篇慢慢读完，只记下作者的「起点和耗时」，不用急着背结论。"`
     - 其余：`"今晚只做一件小事：把你最卡住的那句话写成一行小字，明天照着它去找同路人，不去刷泛泛的大词。"`

### 1.2 `src/lib/focused-round.ts`

- `owl.text`：`"我们就从你夹下来的这句慢慢读起。前后两句也一并留着，随时点开对照它原本的语境。"`
- `dog.text`（非 sample 且非 null 时保持 `quoteRef`）：
  - `comment.contrast`：`"我在评论区也翻到一位不同经历的读者，把原话夹在这儿给你作参考——它是一种真实体验，不算作者的定论。"`
  - `comment` 非反差：`"评论区还有一条读者补充，我也顺手摆上桌；它来自读者留言，不一定是在反驳作者。"`
  - `!comment`（需匹配 `/没有.*精选评论/`）：`"我探头看了一圈，这篇原帖没有返回可核对的精选评论。我不替读者编感受，你觉得这句哪里戳到你了，咱们就顺着你的感觉聊。"`
- `host.text`：`"你夹的这句和原帖我都收进这张小卡里了。今天要不要夹进手账，完全由你拍板。"`

### 1.3 `src/lib/turn-reply.ts`（逐条满足既有测试正则）

- `evidence(room, term)`：
  - `!row`：`"这桌还没带文章进来呢，我手边没有原句。你有哪句话挂在心里，直接带进来就行。"`
  - `term && !body.includes(term)`（匹配 `/没|找不到|不够/`）：``我把这篇带进来的字来回翻了一遍，没找到「${term}」。我不拿别篇替作者补意思，免得把你带偏。``
  - `!excerpt`：`"手边还没有能核对的正文，我先不替作者猜意思。"`
  - `term && definition`：``我帮你翻到了，作者就在这句里解释了「${term}」。咱们先按这篇的语境读，不硬套成放之四海的规矩。``
  - `term && !definition`（匹配 `/分不清|看不出|没.*(解释|交代|定义)|不够/`）：``能核对的是下面这句——光凭这一段，还分不清作者给「${term}」划了什么界线，你没看漏。``
  - `!term`：`"我把这篇的原话摊在下面了。作者写了什么、我们读完心里起了什么波澜，咱们分开看。"`
- `comments(room)`：
  - `row?.origin === "sample"`：`"我凑近看啦，这本试读册没带评论区——没听到真读者说话，我就不替大家编感受啦。"`
  - `!row || !c`：`"我刚探头看了一圈，手边没有这篇可核对的读者评论。没看见别人的声音，也不代表大家都这么想。"`
  - `c.contrast`：`"评论区里有位读者的经历不太一样，我把原话原封不动夹在下面，给你多一个视角作伴。"`
  - 默认：`"我在评论区捡到一条读者补充，顺手摆上桌——这是读者的个人体验，不算原作者的结论。"`
- `cheers`（全部匹配 `/信|支持|陪|站在你|为你/`，不含 `[？?]`，不含 `/利弊|要不要|练|师傅|哥|评论/`；`shiba` 必含 `我相信你`）：
  - `purr_cat`：`"我一直站在你这边。窗边的软椅给你暖着，心里打鼓的时候随时回来靠一会儿。"`
  - `owl`：`"一次尝试不能把你整个人定住。我支持你顺着自己的心意走，不必先向谁证明一定万无一失。"`
  - `shiba`：`"我相信你，真的。不用跟谁比快慢，照着你自己的步子往前走，我就在旁边陪着你。"`
  - `kanshan`：`"这一回听你自己的。我支持你做这个决定，今天不用再向任何人交一份理由。"`
- `encourage` 可选现实阻碍尾句（`ride` 匹配 `/回家|末班车/` 且匹配 `/想|愿意/`，不含 `/查班表|查路线|建议|[？?]/`）：
  - `ride`：`"晚上怎么回家这件事，只要你想，咱们随时可以单独慢慢想个稳妥办法。"`
  - `budget`：`"开销的事不用现在扛着，等你想聊时我再陪你一笔一笔看。"`
  - `time`：`"时间怎么腾出来，等你想聊时咱们再一块儿琢磨。"`
- `offers`（`asking` 必含 `练一句` 且匹配 `/再问|问一次|练/`，不含 `「` / `“`，不含 `/为什么|最[怕担]/`；`ride` 匹配 `/回家|车/`，不含 `/学不会|胆小/`）：
  - `ride`：`"这么晚怎么回家确实让人惦记，真不是小题大做。你愿意的话，咱们可以单独想个稳当办法。"`
  - `asking`：`"听漏了还要再问一次，本来就挺不好意思开口的。要是你想，我可以先陪你练一句？"`
  - `budget`：`"手头紧和心里想不想做，本来就是两码事。要不要咱们一起先看清最开头要付的那一笔？"`
  - `time`：`"腾不出时间真不是你不上心，是日子已经塞得太满了。要不要一起看看，哪一小段最不好挪？"`
  - `other`：`"你已经把最卡心的那块说出来了，在这儿不用从头解释。咱们可以在窗边多坐一会儿。"`
- `steps`（`ride` 必含 `下班` 且匹配 `/班表|下班|末班车/`，不含 `/相信你|利弊/`；`other` 匹配 `/先/`）：
  - `ride`：`"先把最可能晚下班的那一天挑出来，把下班点和末班车时间并排写在一起。今天先只弄清这一天就好。"`
  - `asking`：`"先只把没听清的那一步轻轻说出来就好，比如：「刚才那一步，能再讲一遍吗？」"`
  - `budget`：`"先记下起步时躲不开的那一笔。今天不用把一整年的账都算完。"`
  - `time`：`"先在明天的日程里，替自己圈出一小段谁也抢不走的时间，哪怕只有十分钟。"`
  - `other`：`"先挑一件你心里不抵触、随时喊停也没关系的小动作。今天做到这儿就够了。"`
- `weigh`：
  - `willing === "yes"`：`"想试试这件事其实你心里已经很清楚了。咱们不摊大饼，只看你还拿不准的那一处：你最想先弄清什么？"`
  - 其余：`"别把两种念头揉成一团，咱们轻轻分开看：哪一点在拉着你想去，哪一点又在让你心里发沉？从最在意的一头说起。"`
- `fear`（`willing === "yes"` 匹配 `/想去|想试/`，恰好 1 个 `[？?]`，不含 `/利弊|失败/`）：
  - `willing === "yes"`：`"嗯，听得出来你是真想试试的。一想到真要迈出那一步，最让你心里打鼓的是哪一件事？"`
  - 其余：`"嗯，换作谁走到这儿都会有点发怵。最让你绷紧神经的是哪一刻？"`
- `rehearse`（`asking` 匹配 `/再说一次|再讲一遍|再说一遍/`）：
  - `asking`：`"好，我坐这儿当那个听你说话的人。你可以试着先说一句：「刚才那一步我没听清，能再说一遍吗？」"`
  - 其余：`"好，我在听，不打断你。你可以先把最想说出口的那一句，轻轻念一遍试试。"`
- `listen`（`uncertain` 0 个问号，不含 `/失败|没车/`；默认不含 `/先挑|两件事|什么在吸引|利弊|付出代价|你紧张|你是想|你心里|回家|晚了/`）：
  - `turn.uncertain`：`"说不上来太正常了，情绪本来就不一定有名字。就这么在窗边坐会儿，不用急着给它找理由。"`
  - `/累|疲惫|没力气/`：`"听起来你已经撑了好久、花了不少力气。在这张桌边，不用把话说得多周全，靠一会儿就行。"`
  - `/选择|纠结|拿不定|犹豫/`：`"嗯，两边都挂着你在意的东西，当然不好舍。我就坐这儿听着，绝不催你下结论。"`
  - 默认：`"好，你说，我就在这儿听着。不用把心里话整理成一道等着解的题。"`
- `quiet`：
  - `/晚安|睡/`（匹配 `/晚安/`）：`"晚安，早点歇着。窗边的小灯明天还为你亮着，今天就聊到这儿。"`
  - 其余：`"好，去歇会儿吧，这句不用回。想说话时再推门进来。"`
- `summary`：
  - `ride`：`"你最挂心的是晚了还能不能安稳回家。这一点还没踏实，咱们就先记到这儿，不急着往下压。"`
  - `asking`：`"卡住你的，是没听清时怎么再开口问一遍。咱们先稳稳停在这里，哪天想练了随时叫我。"`
  - `willing === "yes"`：`"想试一试，是你自己听见的心意。剩下的细枝末节，不用逼着今天一口气定完。"`
  - 默认：`room.result?.controlCard && !room.conversation ? room.result.controlCard.oneLineTakeaway : "咱们就轻轻停在你刚才说到的地方。不用为了凑一个收尾，硬替你写下结论。"`
- `ack`：
  - `/谢谢|嗯|好/`：`"嗯，我一直在呢。"`
  - 其余：`"我坐这儿听着呢，不用打草稿，想到哪一句就从哪一句说起。"`

### 1.4 `src/lib/pet-personas.ts` 与 `src/lib/llm.ts`

1. `src/lib/pet-personas.ts` 中的 `PERSONAS` 重新平衡结构，把温暖气质放在前面、同时完整保留所有护栏与边界约束：
   - `purr_cat`：先呈现围炉边的暖意与细腻共情，记住并接住读者亲口说的一个小细节，温暖但不诊断、不读心；只想倾诉时可不提问，不把心事变成作业，不自称「猫猫」，不说「我都记着」或承诺永久记住。
   - `owl`：温和、沉稳、替人理清脉络；把已知与猜测分开，不擅自把读者明说的情境降格为猜测，求支持时理性站边不硬唱反调；说明白一处区别就停，不附赠练习或步骤。
   - `shiba`：忠诚、热心、真切站在读者这一边；问办法才给一个切实小动作，求打气就干脆站在他这边；不做说教式大哥、教练或啦啦队，不汪叫、不喊口号、不凭空夸性格、不保证成功、不强催行动。
   - `kanshan`：窗边的安静主人，沏一壶温茶，用读者自己的一个细节收拢话头；不逐个点名复述、不替人做决定、不宣布对方已释然，留一句就只留一句，想停时就留白。
2. `src/lib/llm.ts` 的 `SYSTEM_PROMPT`：
   - 完整保留 7 条铁律，并补充简洁创作指引：自然呼应读者刚看过的具体处境或句意；不要把生硬免责声明（例如「无评论区」）当成小动物口吻；保留 1 次自然的小动物互相接话或安抚，让圆桌有围炉感。

---

## 二、高共鸣第 3 篇本地试读与更暖的试读圆桌剧本

### 2.1 `src/lib/reading-samples.ts`

- **第 0 篇 `weekend-notebook`（`一页笔记，什么时候才算读完？`）与第 1 篇 `two-bookmarks`（`两张书签，留下两种读法`）的 `slug`、`title`、`paragraphs`、`quote`、`takeaway`、`action` 一字不改**（确保 `verify_companion.py`、`verify_polish.py`、`handoff-intent.test.mjs`、`shared-memory.test.mjs`、`verify_reading_discussion.py`、`verify_bookmarks.py` 全部稳定）。
- 在每个 `sheet` 中显式配置 `mode`、`catBadgeTheme`、`catBadgeName`、`otherSlug` 以及专属温暖台词：
  - `weekend-notebook`：`otherSlug: "two-bookmarks"`，`mode: "topic_digest"`，4 句温暖台词：
    - `purr_cat`：`"这页我也跟着翻到了。书合上之后，哪怕只有一小个没写完的问题留在心里，也值得慢慢讲给我听。"`
    - `owl`（附 `s.quote`）：`"呼噜猫先听着，我把原句夹在这里。这是作者自己收拾书桌时的经历，不是给所有人的标准作业。"`
    - `shiba`：`"我凑近看啦，这本试读册没带评论区，就不替别人编感想啦——不过同册里还有另一种留书签的读法，我顺手夹在下面，你哪天有兴致再翻。"`
    - `kanshan`：``${s.takeaway} 我把这件小事写成了一张手写卡，收不收进手账，完全由你。``
  - `two-bookmarks`：`otherSlug: "weekend-notebook"`（**必须指向 `/?sample=weekend-notebook`**，满足 `verify_companion.py:216`），`mode: "topic_digest"`，4 句温暖台词：
    - `purr_cat`：`"两张颜色不同的书签，一绿一蓝夹在页边，看着就很安心。有哪一句让你想再停下来想想，我都陪着。"`
    - `owl`（附 `s.quote`）：`"我把那句页边笔记夹在下面了。把有画面的经历和大结论分开看，本来就是最踏实的读法。"`
    - `shiba`：`"这本试读册没带评论区，我可不替别人瞎编感受——不过同册还有一篇写「一页笔记什么时候才算读完」的，跟你的蓝书签挺搭，先摆下面啦。"`
    - `kanshan`：``${s.takeaway} 我把这件三分钟小事抄在了卡片上，今天收不收进手账，由你拍板。``
  - **新增第 2 篇（索引 2）：`late-night-scroll`**：
    - `slug`: `"late-night-scroll"`
    - `title`: `"凌晨一点刷完十篇「同龄人都在突破」，越看越慌怎么办？"`
    - `mode`: `"anti_anxiety"`
    - `otherSlug`: `"two-bookmarks"`
    - `paragraphs`：
      1. `"昨晚快一点，我原本只想查一个小问题，结果顺着推荐一连刷了十篇「二十几岁年薪翻倍」「三个月零基础转行成功」。每翻完一篇，手机屏幕越亮，心里反而越像被什么压着。"`
      2. `"关掉屏幕躺下时我突然意识到，那些帖子大多把三年的弯路缩成了三行字，结尾还不忘留一句「私信领路线图」。它们讲的不是我的时间表，却悄悄接管了我今晚的心跳。"`
      3. `"后来我把手机扣在床头，在纸边只写了一句：明早醒来，我真正想弄清的一件小事是什么？写完那行字，心里那股急着追赶谁的劲，才慢慢松下来。"`
    - `quote`: `"它们讲的不是我的时间表，却悄悄接管了我今晚的心跳。"`
    - `takeaway`: `"刷完越看越慌，往往是因为别人的高光剪辑接管了你的时间表——不是你真的落后了。"`
    - `action`: `"今晚把手机反扣三分钟，只写下一件明天醒来你想替自己弄清的小事。"`
    - `catBadgeTheme`: `"cocoa_ragdoll"`, `catBadgeName`: `"陪你熬过深夜的布偶猫"`
    - 5 条台词（呼噜猫开场 → 猫头鹰拆解引用 → 柴犬护短 → 呼噜猫顺毛 → 看山收口）：
      1. `purr_cat` (`warm`)：`"凌晨一点对着亮晃晃的屏幕，越翻心里越发紧，那种感觉我懂。先别急着责怪自己，坐到窗边喘口气，椅子一直给你暖着。"`
      2. `owl` (`glasses`, `quoteRef` = `s.quote`)：`"呼噜猫先陪你坐着，我把原句摊开看了一眼。把三年弯路压成三行字，再留一个私信钩子，这是在贩卖进度条，不是在回答你的处境。"`
      3. `shiba` (`angry_protect`)：`"就是嘛！拿别人剪出来的三行高光，来量你一整年的踏实日子，谁看谁不慌呀！这本试读册没带评论区，我不替别人瞎编，同册有篇教人把不同声音分开夹书签的，先放下面。"`
      4. `purr_cat` (`happy`)：`"好啦好啦，别把尾巴都气蓬了～你看，人家心里那口气已经松下来一点了。"`
      5. `kanshan` (`calm`)：`"别人的时间表听听就好，今晚不用急着追赶任何人。我把这件三分钟能做的小事写成卡片，要不要收进手账，由你拍板。"`
- `sampleRound` 按 `otherSlug` 查找 `other`（不再硬编码 `sampleItems[1 - i]`）。

### 2.2 `src/app/page.tsx` 试读简介同步

- 将第 526 行「这两篇由伴读编辑室撰写……」改为：`"这三篇由伴读编辑室撰写，不是知乎回答；阅读、留便签和开圆桌都可以照常体验。"`

---

## 三、窗边渐进式低语、拍板后余温与更柔和的入座欢迎

### 3.1 `src/components/companion/KanshanDock.tsx` 与 `src/app/page.tsx`

1. `KanshanDock` 新增可选参数 `afterglow?: boolean`。
2. 保持 `.cat-note p` 为 `"有空聊两句吗？"`（满足 `verify_companion.py:139`），绝不复用 `.cat-note` 类名。
3. 当 `!invited && (afterglow || count > 0)` 时显示 `<p className="dock-whisper" data-mood={afterglow ? "afterglow" : undefined} aria-hidden="true" onClick={wake}>...</p>`：
   - `afterglow` 为真：`"刚才那件小事，帮你夹进手账啦"`
   - `count === 1`：`"刚记下 1 篇，想聊点我"`（精确保持 `verify_polish.py:27`）
   - `count === 2`：`"已经陪你记下 2 篇啦，想歇会儿随时点我"`
   - `count >= 3`：``连着翻了 ${count} 篇，头有点涨就来窗边坐坐``
4. 在 `src/app/page.tsx` 增加瞬态 UI 状态 `const [justCommitted, setJustCommitted] = useState(false);`：
   - `commit()` 成功后置为 `true`；
   - `openRoom(...)`、`read(...)` 以及清空记录时置回 `false`；
   - 传给 `<KanshanDock afterglow={justCommitted} ... />`。

### 3.2 `src/components/cabin/CabinModal.tsx`

- 无文章入座提示（`personal && !started`）：`<span>` 改为 `"不用先带一篇文章，心里挂着什么小事都可以慢慢说。"`
- 带文章入座卡（`!started && room && article`）：
  - **保持 `<p>{leadSentence(...)}</p>` 原样不动**（满足 `verify_polish.py:33`）。
  - 保持紧凑单行高度，确保 `360×640` 小屏下「让伙伴挑新闻」「听点科技的」「记个念头」仍在 `.room-flow` 可视区内无需滚动（`verify_polish.py:36-38`）。
  - `<small><Feather size={13} /> 看山替你抄下这一句</small>`
  - `<span>` 文案：
    - `sample`：`"本地试读，不外发文章；想聊随时开口。"`
    - `r || loading`：`"看山正在翻这篇，茶先温着。"`
    - 其余：`"点开聊才会递上这段摘录，放心。"`
- `.reader-floor`（L438-439）：
  - `started`：`"话头留给你，慢慢想，不着急回。"`
  - `!started`：`"窗边的椅子一直空着，想到哪句都可以开口。"`

---

## 四、猫咖手账「那天的暖话」摘录（Keepsake）

### 4.1 `src/types/index.ts`

- `JournalEntry` 新增可选字段：`keepsake?: { speaker: Speaker; text: string };`（完全向后兼容既有本地存档）。

### 4.2 `src/lib/storage.ts`

- 新增校验函数 `validKeepsake(v: unknown)`，确认 `v` 为对象、`speaker` 属于 `["purr_cat", "owl", "shiba", "kanshan"]` 且 `text.trim().length > 0`。
- `getJournal()` 读取时若 `e.keepsake` 合法则保留，否则剥离（`keepsake: undefined`），兼容不带该字段的旧手账。

### 4.3 `src/app/page.tsx` (`commit()`)

- 新增局部辅助函数 `pickKeepsake(room: Room)`：
  - 按暖意优先级从 `room.turns` 末尾往前寻找有非空正文且 `speaker` 依次匹配 `purr_cat` → `shiba` → `kanshan` 的发言；若 `turns` 尚无对应台词，则从 `room.result?.dialogues` 中回退查找 `purr_cat`。
  - 使用 `Array.from(raw.trim())` 截取最多 90 字（超出末尾补 `…`）。
  - 在 `addJournal({...})` 中附带 `...(keepsake ? { keepsake } : {})`。

### 4.4 `src/components/journal/CatJournalDrawer.tsx` 与 `src/app/reading-room.css`

- `CatJournalDrawer` 引入 `names`（`@/lib/companion`）：
  - 顶部说明：有记录时为 ``已收录 ${entries.length} 张 · 每张都是你亲自拍板留下的小凭证。``（保留 `已收录 N 张` 以满足 `verify_polish.py:61`）；无记录时为 `"只收下你亲自拍板的卡片。一起翻过的原帖和那天的暖话，都会悄悄夹在里面。"`。
  - 空状态文案：`"第一张卡片的位置，一直给你暖着。"`
  - 在 `.journal-entry` 的 `.micro` 块之后渲染（仅当 `e.keepsake` 存在时）：
    ```tsx
    {e.keepsake && (
      <blockquote className="journal-keepsake" data-speaker={e.keepsake.speaker}>
        <span>那天{names[e.keepsake.speaker]}说</span>
        <p>「{e.keepsake.text}」</p>
      </blockquote>
    )}
    ```
- `src/app/reading-room.css`：
  - 新增 `.dock-whisper[data-mood="afterglow"]` 样式：`border-color: #d7b292; background: #fdf5ea; color: #7a4c36;`
  - 新增 `.journal-keepsake` 样式：左侧细彩带沿用 `--scarf`（`border-left: 2.5px solid var(--scarf, #628365); background: #fdf9ee; padding: 7px 10px; margin: 8px 0; border-radius: 3px 8px 8px 3px;`），内嵌 `span`（`display: block; font-size: 10.5px; color: var(--scarf, #628365); font-weight: 650; margin-bottom: 2px;`）与 `p`（`margin: 0; font: italic 13px/1.68 var(--serif); color: #5b4d3c;`）。

---

## 五、主动便签与摘记本空状态温情微调

### 5.1 `src/lib/companion.ts`

- 优化 `themes` 主动便签文案（保持选择类含「选择」、摄影类含「拍照」以符合单测正则）：
  - 选择类：`"上回你在两个选择之间来回惦记，我还记得。还没想定的那一半，窗边随时愿意接着听。"`
  - 原文/证据类：`"上回你想把原文里的那句话核对明白。要是它还挂在心里，来窗边咱们再慢慢摊开看。"`
  - 疲惫类：`"上回你说有些累了。窗边的软垫子给你留着，今天不说话，单坐一会儿也挺好。"`
  - 倾诉类：`"你上回说，只想找个人听听。我不出主意，椅子还是照旧给你暖着。"`
  - 摄影类：`"上回聊到了拍照。要是路上又撞见什么想留住的小画面，我随时愿意听你讲。"`
  - 计划类：`"上回说起想做的那件小事，我还记挂着。不管有没有新进度，窗边都有你的位置。"`
- `ordinaryNote`：`"上次聊到一半的小屋还亮着灯。想接着说说，我都在听；想继续安静看书也很好。"`
- `takeNote` 切至私聊兜底（L528）：`"窗边的椅子一直给你留着。今天不管大事小事，想从哪句说起都行。"`
- `mute` 回复（L318）：`"好呀，那我就不主动去敲窗留便签了。哪天你想找人坐坐，推门我都在。"`

### 5.2 `src/components/companion/ReadingNotebook.tsx`

- 阅读记录空状态：`"书签还空着呢。去翻开一个想看的问题，读过的回答看山会替你悄悄夹在这里。"`
- 过去聊天空状态：`"窗边的茶刚温好。点一下右下角的看山，就能进来坐坐。"`

---

## 六、单元测试与全量浏览器验收矩阵

1. 在既有单测集中（如 `scripts/companion.test.mjs`，确认被 `npm run test:companion` 覆盖）补充 3 个轻量断言用例：
   - 第 3 篇试读 `late-night-scroll`：`mode === "anti_anxiety"`、5 条台词、呼噜猫首句不触发红线 2、`curatedSources[0].url === "/?sample=two-bookmarks"`；`two-bookmarks` 仍链接到 `/?sample=weekend-notebook`。
   - `getJournal()` 对包含合法 `keepsake`、畸形 `keepsake` 及旧版无 `keepsake` 条目的读写兼容。
   - `fallback-engine` 在无精选评论时既保留温暖柴犬台词，又保留精确子串 `没有返回可核对的精选评论`，且呼噜猫首句不触发红线 2。
2. 依次运行以下全部检查并记录结果：
   - `npm run typecheck`
   - `npm run test:companion`
   - `npm run build`
   - `npm run pack:trial`
   - `node scripts/verify_companion_api.mjs`
3. 启动临时生产服务于 `http://127.0.0.1:3124`（绝不触碰 `3100`）：
   - `python scripts/verify_group_chat.py --base http://127.0.0.1:3124 --shots docs/group-chat`
   - `python scripts/verify_companion.py --channel msedge --base http://127.0.0.1:3124`
   - `python scripts/verify_trial.py --channel msedge --zip docs/reader-trial/window-seat.zip --base http://127.0.0.1:3124`
   - `python scripts/verify_intent.py --channel msedge --base http://127.0.0.1:3124`
   - `python scripts/verify_proposal.py --base http://127.0.0.1:3124`
   - `python scripts/verify_cabin_layout.py --base http://127.0.0.1:3124`
   - `python scripts/verify_polish.py --base http://127.0.0.1:3124 --shots tmp/review-v3`
   - 使用 Playwright 额外截取本轮温情体验专项截图至 `D:\fluffy-roundtable\tmp\review-v3\warmth\`（包含桌面 `1280×880` 与手机 `390×844`）：
     1. 首页 3 篇试读列表（`01` / `02` / `03`）
     2. 深夜试读 `late-night-scroll` 圆桌群聊完整展示（呼噜猫安抚 → 猫头鹰证据 → 柴犬护短 → 呼噜猫顺毛 → 看山收口）
     3. 猫咖手账内展示带 `.journal-keepsake`（「那天呼噜猫说：……」），确认小猫印章不压文字
     4. 拍板后退回阅读页，右下角显示余温低语 `.dock-whisper[data-mood="afterglow"]`
4. 停止临时 `3124` 端口进程并确认 `3124` 不再监听，输出验收汇总 `D:\fluffy-roundtable\tmp\review-v3\README.md`。
