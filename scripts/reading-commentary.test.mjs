import test from "node:test";
import assert from "node:assert/strict";
import hotSnapshot from "../src/data/live-hot-snapshot.json" with { type: "json" };
import picksSnapshot from "../src/data/companion-picks-snapshot.json" with { type: "json" };
import { catalogRound, catalogRoundFor } from "../src/lib/hot-feed-data.ts";
import { materialForTurn, planPetTurn } from "../src/lib/pet-turn-plan.ts";
import { petMessages } from "../src/lib/pet-personas.ts";
import { requestPetReply } from "../src/lib/pet-model.ts";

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
