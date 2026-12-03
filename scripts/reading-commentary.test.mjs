import test from "node:test";
import assert from "node:assert/strict";
import hotSnapshot from "../src/data/live-hot-snapshot.json" with { type: "json" };
import picksSnapshot from "../src/data/companion-picks-snapshot.json" with { type: "json" };
import { catalogRound, catalogRoundFor } from "../src/lib/hot-feed-data.ts";
import { materialForTurn, planPetTurn } from "../src/lib/pet-turn-plan.ts";
import { petMessages } from "../src/lib/pet-personas.ts";
import { requestPetReply } from "../src/lib/pet-model.ts";
import * as cabin from "../src/lib/companion.ts";
import { readTurn } from "../src/lib/turn-intent.ts";
import { replyToTurn } from "../src/lib/turn-reply.ts";

// 旧机械模板：读完文章进圆桌时绝不能再说这些空话。
const banned = /你想从哪一句聊起|在原回答里的说法|我们一起看看前后文|我把原文放在桌边|可以对着读/;
const allTopics = [...hotSnapshot.topics, ...picksSnapshot.topics];

const trailItem = (a) => ({
  id: a.id,
  title: a.title,
  contentText: a.contentText,
  url: a.url,
  author: a.author,
  authoritylevel: a.authoritylevel,
  voteUpCount: a.voteUpCount,
  comments: a.comments,
  readAt: 1,
});

const replyAs = (value) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
const ask = (p, value, observe = () => {}) =>
  requestPetReply(p, { key: "fixture", model: "fixture" }, new AbortController().signal, async (_u, init) => {
    observe(JSON.parse(init.body));
    return replyAs(value);
  });

test("16 篇真实知乎话题（8 热榜 + 8 情绪）共覆盖，且每篇每条回答都能开聊", () => {
  assert.equal(hotSnapshot.topics.length, 8);
  assert.equal(picksSnapshot.topics.length, 8);
  assert.equal(allTopics.length, 16);
  assert.equal(new Set(allTopics.map((t) => t.id)).size, 16);
});

test("catalogRound：16 篇 × 全部回答都产出四只不同小动物的有观点锐评，零机械模板", () => {
  let calls = 0;
  for (const topic of allTopics) {
    for (const own of topic.answers) {
      const round = catalogRound([trailItem(own)]);
      assert.ok(round, `${topic.id} / ${own.id} should open a round`);
      calls++;
      const speakers = round.dialogues.map((d) => d.speaker);
      assert.deepEqual(speakers, ["purr_cat", "owl", "shiba", "kanshan"], topic.id);
      assert.equal(new Set(speakers).size, 4, topic.id);
      for (const d of round.dialogues) {
        assert.ok(d.text && d.text.trim().length >= 8, `${topic.id} ${d.speaker} too short`);
        assert.ok([...d.text].length <= 140, `${topic.id} ${d.speaker} too long: ${d.text}`);
        assert.doesNotMatch(d.text, banned, `${topic.id} ${d.speaker} mechanical template: ${d.text}`);
      }
      // 看山收口必须抛一个具体好玩的问题邀请读者表态。
      assert.match(round.dialogues.at(-1).text, /[？?]/, `${topic.id} kanshan should ask`);
      // 圆咕挂载真实原文摘录，且必须是当前所读回答的真实子串。
      const owl = round.dialogues.find((d) => d.speaker === "owl");
      assert.ok(owl.quoteRef?.excerpt, `${topic.id} owl evidence`);
      assert.ok(own.contentText.includes(owl.quoteRef.excerpt), `${topic.id} excerpt must be real`);
      assert.equal(owl.quoteRef.sourceUrl, own.url);
      // 摇摇挂载同题另一位答主的真实回答。
      assert.ok(round.curatedSources.length >= 1, `${topic.id} sources`);
      const src = round.curatedSources[0];
      assert.ok(topic.answers.some((a) => a.url === src.url && a.url !== own.url), `${topic.id} source must be a sibling`);
      assert.ok(src.excerpt && src.title && src.author);
      // 小卡片备用文案真诚不空洞。
      assert.ok(round.controlCard.oneLineTakeaway?.trim());
      assert.ok(round.controlCard.microAction?.trim());
      assert.equal(round.meta.llmUsed, false);
    }
  }
  assert.equal(calls, 44, "21 hot answers + 23 pick answers");
});

test("三篇不同风格话题的锐评确实读懂了真实回答（黄渤 / DeepSeek 昇腾 / 大闹天宫）", () => {
  const byId = Object.fromEntries(allTopics.map((t) => [t.id, t]));
  const huangbo = catalogRound([trailItem(byId["2108890123911942976"].answers[0])]);
  assert.match(huangbo.dialogues[0].text, /观众|下饭|普通人/);
  assert.match(huangbo.dialogues[1].text, /挑食|选择|两回事|混为一谈/);
  const deepseek = catalogRound([trailItem(byId["2111195290569131837"].answers[0])]);
  assert.match(deepseek.dialogues[1].text, /吞吐|赚钱|Token|令牌|账|差距/);
  const monkey = catalogRound([trailItem(byId["469971014"].answers[0])]);
  assert.match(monkey.dialogues[0].text, /猴|悟空|天庭|占理/);
});

test("catalogRound 优先尊重读者划选的 bookmarkQuote 作为原文摘录", () => {
  const topic = allTopics[0];
  const own = topic.answers[0];
  const picked = own.contentText.slice(0, 24);
  const round = catalogRound([{ ...trailItem(own), bookmarkQuote: picked }]);
  assert.equal(round.dialogues.find((d) => d.speaker === "owl").quoteRef.excerpt, picked);
});

test("兜底：未入库的新热榜题也产出有态度、零机械模板的四宠锐评", () => {
  const future = {
    id: "future-topic-1",
    title: "年轻人为什么不爱走亲戚了？",
    url: "https://www.zhihu.com/question/future-topic-1",
    summary: "亲戚关系正在变淡。",
    answers: [
      { id: "fa1", title: "年轻人为什么不爱走亲戚了？", url: "https://www.zhihu.com/question/future-topic-1/answer/fa1", author: "甲", authorBadge: "", contentText: "走亲戚变成了一场收入攀比，年轻人只想逃。剩下的都是客套。", authoritylevel: 4, voteUpCount: 90, commentCount: 3, comments: ["太真实了"] },
      { id: "fa2", title: "年轻人为什么不爱走亲戚了？", url: "https://www.zhihu.com/question/future-topic-1/answer/fa2", author: "乙", authorBadge: "", contentText: "不是不爱亲情，是反感被当成展品打量。边界感才是礼貌。", authoritylevel: 4, voteUpCount: 40, commentCount: 1, comments: [] },
    ],
  };
  // 池外未知上下文：安静返回 undefined，不吐空话。
  assert.equal(catalogRound([trailItem(future.answers[0])]), undefined);
  // 兜底分支：题已找到但 commentaries 未覆盖时，仍要基于真实标题/摘录/第二答生成有观点锐评。
  const own = future.answers[0], other = future.answers[1];
  const round = catalogRoundFor(future, own, other, trailItem(own), 1);
  assert.ok(round);
  assert.deepEqual(round.dialogues.map((d) => d.speaker), ["purr_cat", "owl", "shiba", "kanshan"]);
  for (const d of round.dialogues) {
    assert.doesNotMatch(d.text, banned, `fallback ${d.speaker}: ${d.text}`);
    assert.ok(d.text.trim().length >= 8);
  }
  // 兜底也要扎根真实原文与同题另一答，而不是泛泛空话。
  const owl = round.dialogues.find((d) => d.speaker === "owl");
  assert.ok(own.contentText.includes(owl.quoteRef.excerpt));
  assert.equal(round.curatedSources[0].url, other.url);
  assert.match(round.dialogues.at(-1).text, /[？?]/);
});

// ---------------------------------------------------------------------------
// 在线真模型「聊文章」共读锐评接力
// ---------------------------------------------------------------------------

const huangboTitle = "黄渤称几乎没戏可拍，横店影视剧组供给大幅收缩，内娱演员是否进入失业时代？";
const coReadPacket = {
  mode: "reader",
  reading: { title: huangboTitle, excerpt: "黄渤的\"没戏拍\"和横店的\"没戏拍\"是两回事儿。一个是选择，一个是命运。" },
  turns: [{ speaker: "user", text: "聊聊这段原文，我觉得作者把两件事混为一谈了。" }],
};

test("natural article stance shares only on the relevant turn", () => {
  for (const text of ["我觉得现在确实资本太短视了，根本不好好打磨剧本", "横店那边呢？"]) {
    const current = materialForTurn({ ...coReadPacket, turns: [{ speaker: "user", text }] });
    assert.deepEqual(current.reading, coReadPacket.reading);
    assert.equal(planPetTurn(current).coRead, true);
    for (const aside of ["我觉得明天该买菜了", "昨天我用这段原文做了张卡", "我有点害怕，陪陪我"]) {
      const last = { speaker: "user", text: aside };
      const next = materialForTurn({ ...current, turns: [...current.turns, { speaker: "owl", text: current.reading.excerpt }, last] });
      assert.deepEqual(next, { mode: "reader", turns: [last] });
    }
  }
});

test("planPetTurn：带文章的非事实讨论轮标记 coRead，事实轮/换人轮/负面轮不标记", () => {
  assert.equal(planPetTurn(coReadPacket).coRead, true);
  const fact = { mode: "reader", reading: { title: "门外", excerpt: "门外传来一声汪！" }, turns: [{ speaker: "user", text: "猫头鹰，作者写了什么？" }] };
  const fp = planPetTurn(fact);
  assert.equal(fp.fact, true);
  assert.equal(fp.coRead, false);
  const handoff = { mode: "handoff", reading: coReadPacket.reading, turns: [...coReadPacket.turns, { speaker: "owl", text: "我先拆一层。" }] };
  assert.equal(planPetTurn(handoff).coRead, false);
  const drama = { mode: "reader", turns: [{ speaker: "user", text: "今天心情不好，被老板骂了" }] };
  assert.equal(planPetTurn(drama).coRead, false);
  // 点名某只时仍由那只单独接话，不强行接力。
  const named = { ...coReadPacket, turns: [{ speaker: "user", text: "圆咕，聊聊这段原文，你怎么看？" }] };
  assert.equal(planPetTurn(named).coRead, false);
});

test("petMessages：共读锐评轮生成正向引导、允许 replies[] 多宠交锋，并递上桌上原句", () => {
  const [sys, user] = petMessages(coReadPacket);
  assert.match(sys.content, /共读|锐评/);
  assert.match(sys.content, /replies/);
  assert.match(sys.content, /圆桌/);
  for (const name of ["糯糯", "圆咕", "摇摇", "看山"]) assert.match(sys.content, new RegExp(name));
  assert.doesNotMatch(sys.content, banned);
  const payload = JSON.parse(user.content);
  assert.deepEqual(payload.桌上原句, coReadPacket.reading);
});

test("requestPetReply：共读轮解析 2 只接力，放宽 max_tokens，reply 与 replies[0] 兼容", async () => {
  let sent;
  const result = await ask(coReadPacket, {
    replies: [
      { speaker: "shiba", text: "就是！头部挑食和底层失业根本两码事，混在一起谈纯属和稀泥。", sticker: "yaoyao_fierce" },
      { speaker: "owl", text: "原句只给了结论，没摊开代价。把选择和命运分开，这账才算得清。你更心疼哪一头？", sticker: "yuangu_smirk" },
    ],
  }, (b) => (sent = b));
  assert.equal(sent.max_tokens, 700);
  assert.ok(Array.isArray(result.replies));
  assert.equal(result.replies.length, 2);
  assert.equal(new Set(result.replies.map((r) => r.speaker)).size, 2);
  assert.equal(result.speaker, result.replies[0].speaker);
  assert.equal(result.text, result.replies[0].text);
  // 旧单条格式平滑兼容。
  const single = await ask(coReadPacket, { speaker: "purr_cat", text: "这句戳到的是咱们普通观众。" });
  assert.equal(single.speaker, "purr_cat");
  assert.equal(single.replies, undefined);
});

test("事实核查轮仍严守原句证据契约，不被共读接力污染", async () => {
  const excerpt = "门外传来一声汪！";
  const p = { mode: "reader", reading: { title: "门外", excerpt }, turns: [{ speaker: "user", text: "猫头鹰，作者写了什么？" }] };
  let sent;
  const r = await ask(p, { speaker: "owl", evidence: excerpt }, (b) => (sent = b));
  assert.equal(sent.max_tokens, 400);
  assert.equal(r.text, `能核对的是这一句：「${excerpt}」`);
  assert.equal(r.replies, undefined);
  const sys = petMessages(p)[0].content;
  assert.match(sys, /evidence/);
  assert.doesNotMatch(sys, /replies/);
});

test("带文章的安慰/打气仍是单气泡陪伴，不被误升级成锐评接力", async () => {
  const p = { mode: "reader", reading: { title: "一页笔记", excerpt: "下次翻到这一页，我想记起哪一件事？" }, turns: [{ speaker: "user", text: "猫猫，用这段原文安慰我一下。" }] };
  assert.equal(planPetTurn(p).coRead, false);
  const r = await ask(p, { speaker: "purr_cat", text: "这句读起来挺温柔。" });
  assert.deepEqual(r, { speaker: "purr_cat", text: "这句读起来挺温柔。" });
});

// ---------------------------------------------------------------------------
// 避风塘实测翻车回归：读者正常求知提问，小动物必须有主意、真查过、直接答，
// 绝不反问甩锅、绝不聊美食配愤怒拍桌贴纸、收尾必须把话答圆落地。
// ---------------------------------------------------------------------------

const bftTopic = hotSnapshot.topics.find((t) => t.title.includes("避风塘"));
const bftTitle = bftTopic.title;
// 真实 TableReading： excerpt 是所读回答的真实首句（≤160 字）。
const bftReading = {
  title: bftTitle,
  excerpt: "恕我直言，这种短视频里那种动不动就“揭秘后厨黑幕”的爆料，10个里面 7个是为了卖货编故事没安好心，剩下几个可能连初三化学都没及格。",
};
const bftQuestion = "避风塘挺好吃的，为什么使用味精";
const bftWorry = "不是吧，但是如果是味精挺吓人的";
const bftPacket = { mode: "reader", reading: bftReading, turns: [{ speaker: "user", text: bftQuestion }] };
const bftWorryPacket = { mode: "reader", reading: bftReading, turns: [{ speaker: "user", text: bftWorry }] };

const coReadStickers = new Set([
  "yaoyao_curious", "yaoyao_cheer", "yaoyao_listen",
  "yuangu_curious", "yuangu_smirk", "yuangu_listen",
  "nuonuo_curious", "nuonuo_cheer", "nuonuo_listen",
  "kanshan_note", "kanshan_curious", "kanshan_listen",
]);
const chars = (s) => [...s].length;
// 收尾必须是有信息量的陈述句：整条不含问号，也不把问题甩回读者。
const closesWithStatement = (t) =>
  !/[？?]/.test(t) && !/你觉得|你说呢|你更|哪一点|你怎么看|你去查|你自己查|尝一口/.test(t);

test("digestForReadingTitle：避风塘/DeepSeek 等真实话题给出紧凑干货摘要，未知标题物理缺省", async () => {
  const { digestForReadingTitle } = await import("../src/lib/companion-picks.ts");
  const bft = digestForReadingTitle(bftTitle);
  assert.ok(bft, "避风塘应有干货摘要");
  assert.ok(chars(bft) >= 260 && chars(bft) <= 340, `避风塘摘要字数 ${chars(bft)} 应在 260～340`);
  for (const kw of ["蒜酥", "豆豉", "面包糠", "谷氨酸钠", "提鲜"]) assert.ok(bft.includes(kw), `避风塘摘要应含 ${kw}`);
  const ds = digestForReadingTitle(hotSnapshot.topics.find((t) => t.title.includes("DeepSeek")).title);
  assert.ok(ds && ds.includes("7409") && ds.includes("17840"), "DeepSeek 摘要应保留吞吐硬数据");
  assert.ok(chars(ds) >= 260 && chars(ds) <= 340, `DeepSeek 摘要字数 ${chars(ds)}`);
  // 情绪精选题也在池子里，给得出摘录式摘要。
  assert.ok(digestForReadingTitle(picksSnapshot.topics[0].title));
  // 物理缺省：池外标题绝不硬编。
  assert.equal(digestForReadingTitle("一个完全不存在的知乎问题？"), undefined);
  assert.equal(digestForReadingTitle(""), undefined);
});

test("petMessages：避风塘求知提问走 coRead，注入真实干货，提示词直答不反问、零愤怒贴纸", () => {
  const plan = planPetTurn(bftPacket);
  assert.equal(plan.coRead, true);
  assert.equal(plan.fact, false);
  const [sys, user] = petMessages(bftPacket);
  const payload = JSON.parse(user.content);
  assert.deepEqual(payload.桌上原句, bftReading);
  const digest = payload["小动物刚翻完这篇知乎帖整理出的干货"];
  assert.ok(digest, "coRead 轮应注入避风塘真实干货");
  for (const kw of ["蒜酥", "豆豉", "面包糠"]) assert.ok(digest.includes(kw), `干货应含 ${kw}`);
  // 正向引导：有主意、正面直答、绝不反问甩锅、收尾落地、放宽到 180 字。
  assert.match(sys.content, /有主意/);
  assert.match(sys.content, /正面直答/);
  assert.match(sys.content, /绝不把问题反问甩回给读者/);
  assert.match(sys.content, /最后一条/);
  assert.match(sys.content, /陈述句/);
  assert.match(sys.content, /180/);
  assert.doesNotMatch(sys.content, /≤ 120|邀请读者表态|你更心疼哪一头/);
  // 共读贴纸可选集只有轻松/好奇/机智档，愤怒拍桌与心疼递纸都不在列。
  assert.match(sys.content, /yaoyao_curious/);
  assert.doesNotMatch(sys.content, /yaoyao_fierce|nuonuo_comfort/);
  // few-shot 必须有避风塘美食求知示范，且示例自身零反问、零愤怒贴纸。
  assert.match(sys.content, /避风塘/);
  assert.match(sys.content, /蒜酥|金银蒜/);
  // 担忧追问同样走 coRead 并注入干货。
  assert.equal(planPetTurn(bftWorryPacket).coRead, true);
  const worryPayload = JSON.parse(petMessages(bftWorryPacket)[1].content);
  assert.ok(worryPayload["小动物刚翻完这篇知乎帖整理出的干货"]);
});

test("fact 证据轮绝不注入干货摘要，原句证据边界 100% 守住", () => {
  const factPacket = { mode: "reader", reading: bftReading, turns: [{ speaker: "user", text: "这段原文写了什么？" }] };
  const plan = planPetTurn(factPacket);
  assert.equal(plan.fact, true);
  assert.equal(plan.coRead, false);
  const payload = JSON.parse(petMessages(factPacket)[1].content);
  assert.ok(!("小动物刚翻完这篇知乎帖整理出的干货" in payload));
  assert.ok(!("看山刚在知乎翻到的相关帖子" in payload));
});

test("cleanCoReadItem：共读轮误配 yaoyao_fierce 自动纠偏 curious，负面/打盹贴纸丢弃，轻松档保留", async () => {
  const r = await ask(bftPacket, {
    replies: [
      { speaker: "shiba", text: "那口酥香明明是炸蒜的焦香，凭啥说是味精炸的！", sticker: "yaoyao_fierce" },
      { speaker: "owl", text: "正宗做法靠金银蒜酥、豆豉配面包糠起酥，味精高温只会焦苦，根本炸不成金沙。", sticker: "yuangu_smirk" },
    ],
  });
  assert.equal(r.replies[0].sticker, "yaoyao_curious");
  assert.equal(r.replies[1].sticker, "yuangu_smirk");
  const dropped = await ask(bftPacket, {
    replies: [
      { speaker: "purr_cat", text: "这锅不该味精背。", sticker: "nuonuo_comfort" },
      { speaker: "kanshan", text: "记下了，蒜酥才是灵魂。", sticker: "kanshan_note" },
    ],
  });
  assert.equal(dropped.replies[0].sticker, undefined);
  assert.equal(dropped.replies[1].sticker, "kanshan_note");
  const sleepy = await ask(bftPacket, {
    replies: [
      { speaker: "shiba", text: "我先闻闻这盘蒜香。", sticker: "yaoyao_sleepy" },
      { speaker: "owl", text: "蒜酥有纤维感，蒜香粉配料表味精排第一，一对照就分清。", sticker: "yuangu_curious" },
    ],
  });
  assert.equal(sleepy.replies[0].sticker, undefined);
  assert.equal(sleepy.replies[1].sticker, "yuangu_curious");
});

// 离线公开版：真实房间 + 真实授权原句，直接问 → 2 宠干货接力。
const bftRoom = () =>
  cabin.startThread(cabin.emptyBook(), "topic:bft", [trailItem(bftTopic.answers[0])], 1_800_000_000_000).threads[0];
const offlineAsk = (text, reading = bftReading, room = bftRoom()) =>
  replyToTurn(room, text, readTurn(text), reading);

function assertDirectRelay(result, { keywords, firstSpeakers = ["shiba", "purr_cat"], lastSpeakers = ["owl", "kanshan"] }) {
  assert.ok(Array.isArray(result.replies) && result.replies.length === 2, "应是 2 宠接力");
  const [a, b] = result.replies;
  assert.notEqual(a.speaker, b.speaker);
  assert.ok(firstSpeakers.includes(a.speaker), `好奇/追问宠应排第一，实际 ${a.speaker}`);
  assert.ok(lastSpeakers.includes(b.speaker), `懂行科普宠应收尾，实际 ${b.speaker}`);
  assert.equal(result.speaker, a.speaker);
  assert.equal(result.text, a.text);
  const joined = a.text + b.text;
  for (const kw of keywords) assert.ok(joined.includes(kw), `干货应含 ${kw}：${joined}`);
  assert.ok(closesWithStatement(b.text), `收尾必须是落地陈述句：${b.text}`);
  assert.ok(chars(joined) <= 180, `共读接力总字数 ${chars(joined)} 应 ≤180`);
  for (const beat of result.replies) {
    assert.ok(!beat.sticker || coReadStickers.has(beat.sticker), `非法共读贴纸 ${beat.sticker}`);
    assert.notEqual(beat.sticker, "yaoyao_fierce");
  }
  assert.ok(!/你觉得|你说呢|哪一点最能印证/.test(joined), "绝不反问甩锅给读者");
}

test("离线避风塘「为什么使用味精」：2 宠直接答出真实做法与立场，零反问收尾", () => {
  const r = offlineAsk(bftQuestion);
  for (const beat of r.replies) assert.doesNotMatch(beat.text, /[？?]|凭啥/, "两位伙伴都要直答，不用反问质疑读者");
  assertDirectRelay(r, { keywords: ["蒜酥", "豆豉", "面包糠", "提鲜"] });
  assert.ok(!/尝一口|你自己查|你去查/.test(r.replies.map((x) => x.text).join("")), "不说阴阳怪气空话");
});

test("离线避风塘「如果是味精挺吓人的」：正面答安全与分辨，收尾把话答圆，不留悬空问题", () => {
  const r = offlineAsk(bftWorry);
  assertDirectRelay(r, { keywords: ["无毒", "分辨"] });
  const joined = r.replies.map((x) => x.text).join("");
  assert.ok(/焦谷氨酸钠|谷氨酸钠/.test(joined), "应给出安全性实质依据");
  assert.ok(/蒜香粉|配料表|纤维/.test(joined), "应给出实际分辨办法");
  assert.ok(!/尝一口|真好奇你/.test(joined), "绝不绕开安全担忧说空话");
  // 最后一条绝不含任何问句（包括宠物间悬空提问）。
  assert.ok(!/[？?]/.test(r.replies.at(-1).text));
});

test("离线其他热榜话题提问也直答干货（DeepSeek/黄渤/RTX5090/大闹天宫）", () => {
  const cases = [
    ["DeepSeek", "国产算力真能按最高标准跑 AI 了吗，差距到底多大？", ["7409", "17840"]],
    ["黄渤", "黄渤真的没戏拍了吗？横店那边怎么回事？", ["横店"]],
    ["RTX5090", "转转道个歉就能挽回信任吗？这报价到底怎么回事？", ["8888", "13500"]],
    ["大闹天宫", "猴哥大闹天宫到底占不占理？", ["天条"]],
  ];
  for (const [cue, question, keywords] of cases) {
    const topic = hotSnapshot.topics.find((t) => t.title.includes(cue));
    const reading = { title: topic.title, excerpt: topic.answers[0].contentText.split(/(?<=[。！？])|\n/u)[0].slice(0, 160) };
    const room = cabin.startThread(cabin.emptyBook(), `topic:${topic.id}`, [trailItem(topic.answers[0])], 1_800_000_000_000).threads[0];
    const r = offlineAsk(question, reading, room);
    assertDirectRelay(r, { keywords });
  }
});

test("离线公开版 startSpeech 带授权原句提问：relay 落位 2 宠直答，不再反问读者", () => {
  const book = cabin.startThread(cabin.emptyBook(), "topic:bft", [trailItem(bftTopic.answers[0])], 1_800_000_000_000);
  const speech = cabin.startSpeech(book, "topic:bft", bftQuestion, 1_800_000_000_001, false, bftReading);
  assert.ok(Array.isArray(speech.relay) && speech.relay.length === 2, "startSpeech 应产出 2 宠 relay");
  assert.ok(closesWithStatement(speech.relay.at(-1).text));
  const joined = speech.relay.map((x) => x.text).join("");
  assert.ok(joined.includes("蒜酥") && joined.includes("面包糠"));
});

test("离线池外话题提问物理缺省：没有干货就不硬编，回落到原有观点接话", () => {
  const unknown = { title: "一个完全没入库的新问题？", excerpt: "这是某篇陌生文章的首句。" };
  const r = offlineAsk("为什么会出现这种情况？", unknown);
  assert.equal(r.replies, undefined);
});
