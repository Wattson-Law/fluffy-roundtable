import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as cabin from "../src/lib/companion.ts";
import { readTurn, detectEmotion, isNegativeEmotion } from "../src/lib/turn-intent.ts";
import { planPetTurn } from "../src/lib/pet-turn-plan.ts";
import { requestPetReply } from "../src/lib/pet-model.ts";
import { PERSONAS, petMessages } from "../src/lib/pet-personas.ts";
import {
  allCompanionPickTopics,
  findCompanionPickTopic,
  recommendPicksForTurn,
} from "../src/lib/companion-picks.ts";
import {
  STICKERS,
  isValidSticker,
  emotionStickerFor,
} from "../src/lib/sticker-pack.ts";

const at = 1_800_000_000_000;
const key = cabin.PERSONAL_ROOM;
const newBook = () => cabin.startThread(cabin.emptyBook(), key, [], at);
const pets = (b) => b.threads[0].turns.filter((t) => t.speaker !== "user");
const last = (b) => b.threads[0].turns.at(-1);

// 黑名单敷衍词：负面轮绝不能拿这些当主体。
const blacklist = /喝口热的|早点躺下|早点睡|先不急着讲道理|你的感受很正常|换位思考|你觉得呢/;
const cheerless = (list) => list.every((t) => !t.sticker || !t.sticker.endsWith("_cheer"));
const distinct = (list) => new Set(list.map((t) => t.speaker)).size === list.length;

test("情绪是一等字段：日常委屈/背刺/感情失落都被精准识别", () => {
  assert.equal(detectEmotion("今天心情不好，被老板骂了"), "angry");
  assert.equal(detectEmotion("她把我吐槽领导的话原样告诉了领导"), "betrayed");
  assert.equal(detectEmotion("发一大段他就回个嗯，是不是不爱我了"), "heartbreak");
  assert.ok(isNegativeEmotion(readTurn("今天心情不好，被老板骂了").emotion));
  assert.equal(detectEmotion("今天窗外的云很好看。"), "neutral");
  // 既有倾诉/害怕样本不被误判成爆点，保持原来的单拍陪伴。
  assert.equal(detectEmotion("我对着同一页看了三遍，还是烦。"), "neutral");
  assert.equal(detectEmotion("我想去读书会分享这页笔记，就是有点不敢。"), "neutral");
});

test("被老板骂了 → 2～3 只不同宠物接力护短，绝不笑着陪你哭", () => {
  const b = cabin.say(newBook(), key, "今天心情不好，被老板骂了", at + 1);
  const line = pets(b);
  assert.ok(line.length >= 2 && line.length <= 3, `relay length ${line.length}`);
  assert.ok(distinct(line), "each beat is a different pet");
  assert.ok(line.some((t) => t.speaker === "shiba"), "摇摇先站队护短");
  assert.ok(cheerless(line), "no cheer sticker on a negative turn");
  assert.ok(line.every((t) => !blacklist.test(t.text)), "no defensive customer-service filler");
  assert.ok(line.some((t) => /老板|当众/.test(t.text)), "reuse the reader's concrete noun");
  assert.ok(line.every((t) => t.sticker && isValidSticker(t.sticker)), "emotion-bound sticker");
});

test("有什么办法吗（接在被骂之后）不再被误判 ack，给出可执行招数的多宠接力", () => {
  const first = cabin.say(newBook(), key, "今天心情不好，被老板骂了", at + 1);
  const b = cabin.say(first, key, "有什么办法吗", at + 2);
  assert.equal(b.threads[0].conversation.need, "act");
  const line = pets(b).slice(-3);
  assert.ok(line.length >= 2 && line.length <= 3);
  assert.ok(distinct(line));
  assert.ok(cheerless(line));
  assert.ok(line.every((t) => !blacklist.test(t.text)));
  assert.ok(line.some((t) => t.speaker === "owl"), "圆咕拆逻辑给真招");
  assert.ok(
    line.some((t) => /明天|先|可以|试着|写|发|留|挑|问/.test(t.text)),
    "a concrete, doable step",
  );
});

test("被朋友背刺 → betrayed，多宠接力且情绪贴纸正确", () => {
  const b = cabin.say(newBook(), key, "她把我吐槽领导的话原样告诉了领导", at + 1);
  assert.equal(b.threads[0].conversation.emotion, "betrayed");
  const line = pets(b);
  assert.ok(line.length >= 2 && line.length <= 3);
  assert.ok(distinct(line));
  assert.ok(cheerless(line));
  assert.ok(line.every((t) => !blacklist.test(t.text)));
  assert.ok(line.some((t) => /告状|原样|领导|背/.test(t.text)));
  for (const t of line) {
    assert.ok(t.sticker);
    assert.match(t.sticker, /_(fierce|smirk|note|listen|comfort)$/);
  }
});

test("对象只回嗯 → heartbreak，圆咕行为验证法 + 糯糯细节共情，不无脑劝分", () => {
  const b = cabin.say(newBook(), key, "发一大段他就回个嗯，是不是不爱我了", at + 1);
  assert.equal(b.threads[0].conversation.emotion, "heartbreak");
  const line = pets(b);
  assert.ok(line.length >= 2 && line.length <= 3);
  assert.ok(distinct(line));
  assert.ok(cheerless(line));
  assert.ok(line.every((t) => !blacklist.test(t.text)));
  assert.ok(line.some((t) => t.speaker === "owl"), "圆咕给行为验证法");
  assert.ok(line.some((t) => t.speaker === "purr_cat"), "糯糯接住细节");
  assert.ok(line.every((t) => !/分手吧|赶紧分|离了吧|直接分/.test(t.text)), "不无脑劝分");
  assert.ok(line.some((t) => /嗯|一大段/.test(t.text)), "reuse the concrete detail");
});

const reader = (text) => ({ mode: "reader", turns: [{ speaker: "user", text }] });
const replyAs = (value) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
const ask = (p, value, observe = () => {}) =>
  requestPetReply(p, { key: "fixture", model: "fixture" }, new AbortController().signal, async (_u, init) => {
    observe(JSON.parse(init.body));
    return replyAs(value);
  });

test("线上单请求多宠接力：解析 replies[]，放宽 max_tokens，保留 reply 兼容", async () => {
  const p = reader("今天心情不好，被老板骂了");
  assert.equal(planPetTurn(p).drama, true);
  let sent;
  const result = await ask(
    p,
    {
      replies: [
        { speaker: "shiba", text: "当众骂人算什么本事，摇摇先替你炸毛！", sticker: "yaoyao_fierce", emotion: "angry" },
        { speaker: "purr_cat", text: "被老板当着那么多人面说，换谁心里都堵。", sticker: "nuonuo_comfort" },
        { speaker: "owl", text: "明天先把那件事的过程写下来，事实归事实，情绪归情绪。", sticker: "yuangu_smirk" },
      ],
    },
    (body) => (sent = body),
  );
  assert.equal(sent.max_tokens, 900);
  assert.ok(Array.isArray(result.replies));
  assert.equal(result.replies.length, 3);
  assert.equal(result.speaker, "shiba");
  assert.equal(result.text, result.replies[0].text);
  assert.ok(result.replies.every((r) => !r.sticker?.endsWith("_cheer")));

  // 旧格式平滑包装为单条，不破坏既有断言。
  const single = await ask(p, { speaker: "shiba", text: "我站你这边。" });
  assert.equal(single.speaker, "shiba");
  assert.equal(single.text, "我站你这边。");

  // 非法项被过滤，cheer 贴纸在负面轮被丢弃。
  const filtered = await ask(p, {
    replies: [
      { speaker: "shiba", text: "护短！", sticker: "yaoyao_cheer" },
      { speaker: "robot", text: "非法角色" },
      { speaker: "purr_cat", text: "我接住你。" },
      { speaker: "owl", text: "给你个真招。" },
      { speaker: "kanshan", text: "第四条应被截断。" },
    ],
  });
  assert.ok(filtered.replies.length <= 3);
  assert.ok(filtered.replies.every((r) => r.speaker !== "robot"));
  assert.ok(filtered.replies.every((r) => !r.sticker?.endsWith("_cheer")));
});

test("非负面轮保持原协议：max_tokens 400、单条 reply、提示词精简", async () => {
  const p = reader("今天有点累，只想有人听。");
  assert.equal(planPetTurn(p).drama, false);
  let sent;
  const r = await ask(p, { speaker: "purr_cat", text: "我在这儿听着。" }, (b) => (sent = b));
  assert.equal(sent.max_tokens, 400);
  assert.equal(r.speaker, "purr_cat");
  assert.equal(r.replies, undefined);
  const prompt = petMessages(p)[0].content;
  assert.ok(prompt.length < 2600);
});

test("负面轮系统提示词：四层正向拟人结构 + 自然追问 + 真实荐帖 few-shot，告别禁止清单", () => {
  const prompt = petMessages(reader("今天心情不好，被老板骂了"))[0].content;
  // Layer 1 圆桌世界观 / Layer 2 四张正向灵魂卡 / Layer 3 场景小纸条 / few-shot 群聊示例
  assert.match(prompt, /圆桌/);
  for (const name of ["摇摇", "糯糯", "圆咕", "看山"]) assert.match(prompt, new RegExp(name));
  assert.match(prompt, /追问/);
  assert.match(prompt, /知乎/);
  assert.match(prompt, /replies/);
  assert.match(prompt, /老板/);
  assert.match(prompt, /当众/);
  assert.match(prompt, /搭腔/);
  assert.match(prompt, /140/);
  // 旧黑名单禁令与文艺腔怪话全部清除
  assert.doesNotMatch(prompt, /黑名单|严禁|喝口热的|早点躺下|先不急着讲道理|你的感受很正常|换位思考|你觉得呢/);
  assert.doesNotMatch(prompt, /沏一壶温茶|茶边|还需核实的是没给出的原因|别附赠问法|记在茶边|不催你往下说/);
});

test("pet-personas 源文件精简清爽：不再残留旧茶腔与禁止清单补丁", () => {
  const src = readFileSync(new URL("../src/lib/pet-personas.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /沏一壶温茶|茶边|还需核实的是没给出的原因|别附赠问法/);
  assert.doesNotMatch(src, /黑名单|严禁/);
});

test("V4.0 灵魂卡注入「敢」字活人本能：既安慰又敢指出问题，零旧禁词", () => {
  assert.match(PERSONAS.owl, /指出问题/);
  assert.match(PERSONAS.owl, /泼清醒冷水/);
  assert.match(PERSONAS.owl, /盲点|代价/);
  assert.match(PERSONAS.shiba, /拉黑/);
  assert.match(PERSONAS.shiba, /江湖气|拍桌炸毛/);
  assert.match(PERSONAS.purr_cat, /暖但不瞎捧/);
  assert.match(PERSONAS.purr_cat, /怕扣钱|怕白跑/);
  assert.match(PERSONAS.kanshan, /领读官/);
  assert.match(PERSONAS.kanshan, /刘看山（看山）/);
  for (const s of Object.values(PERSONAS))
    assert.doesNotMatch(s, /沏一壶温茶|茶边|还需核实的是没给出的原因|别附赠问法|黑名单|严禁/);
});

test("V4.0 dramaSystem：护短不等于无脑拍马屁，安慰 + 指出问题与代价 + 钩子互动，示例三合法 JSON", () => {
  const prompt = petMessages(reader("今天心情不好，被老板骂了"))[0].content;
  assert.match(prompt, /护短不等于无脑拍马屁/);
  assert.match(prompt, /钩子/);
  assert.match(prompt, /代价/);
  assert.match(prompt, /140/);
  assert.match(prompt, /示例三/);
  assert.doesNotMatch(prompt, /喝口热的|早点躺下|先不急着讲道理|你的感受很正常|换位思考|你觉得呢/);
  const fewShots = prompt.split("\n").filter((l) => l.trim().startsWith('{"replies"')).map((l) => JSON.parse(l));
  assert.ok(fewShots.every((o) => Array.isArray(o.replies)), "所有 few-shot 合法单行 JSON");
  const three = fewShots.find((o) => o.replies.length === 3 && o.replies[0].speaker === "purr_cat");
  assert.ok(three, "示例三：糯糯看穿 → 摇摇上头 → 圆咕按住");
  assert.deepEqual(three.replies.map((x) => x.speaker), ["purr_cat", "shiba", "owl"]);
  assert.deepEqual(three.replies.map((x) => x.sticker), ["nuonuo_comfort", "yaoyao_fierce", "yuangu_smirk"]);
  assert.match(three.replies[1].text, /拉黑/);
  assert.match(three.replies[2].text, /申诉|扣钱/);
});

test("情绪贴纸档位新增但不破坏 24 枚正典目录，映射严格情绪绑定", () => {
  assert.equal(STICKERS.length, 24);
  assert.ok(isValidSticker("yaoyao_fierce"));
  assert.ok(isValidSticker("nuonuo_comfort"));
  assert.ok(isValidSticker("yuangu_smirk"));
  assert.ok(isValidSticker("kanshan_note"));
  assert.equal(emotionStickerFor("shiba", "angry").id, "yaoyao_fierce");
  assert.equal(emotionStickerFor("owl", "betrayed").id, "yuangu_smirk");
  assert.equal(emotionStickerFor("kanshan", "angry").id, "kanshan_note");
  assert.equal(emotionStickerFor("purr_cat", "hurt").id, "nuonuo_comfort");
  assert.equal(emotionStickerFor("purr_cat", "heartbreak").id, "nuonuo_comfort");
  // 负面情绪永远不返回 cheer。
  for (const who of ["shiba", "purr_cat", "owl", "kanshan"])
    for (const e of ["angry", "hurt", "betrayed", "heartbreak", "anxious"]) {
      const s = emotionStickerFor(who, e);
      assert.ok(s, `${who}/${e} should have a sticker`);
      assert.ok(!s.id.endsWith("_cheer"));
    }
});

// ---------------------------------------------------------------------------
// 看山真实知乎荐帖：companion-picks 匹配模块 + 四层提示词 Layer 4 物理缺省注入
// ---------------------------------------------------------------------------

const userTurn = (text) => ({ speaker: "user", text });

test("真实推荐池：8 篇高赞多回答话题，findCompanionPickTopic 按 id 取出完整可阅读话题", () => {
  const topics = allCompanionPickTopics();
  assert.equal(topics.length, 8);
  const ids = topics.map((t) => t.id);
  for (const id of [
    "pick-boss-1", "pick-boss-2", "pick-betray-1", "pick-betray-2",
    "pick-partner-1", "pick-partner-2", "pick-anxious-1", "pick-anxious-2",
  ]) assert.ok(ids.includes(id), id);
  for (const t of topics) {
    assert.ok(t.answers.length >= 2, t.id);
    const full = findCompanionPickTopic(t.id);
    assert.equal(full?.title, t.title);
    assert.ok(
      full.answers.every(
        (a) => a.contentText.length >= 80 && a.url.startsWith("https://www.zhihu.com/question/"),
      ),
      t.id,
    );
  }
  assert.equal(findCompanionPickTopic("made-up-id"), undefined);
});

test("recommendPicksForTurn：四大场景精准匹配 1～2 篇真实帖子，闲聊物理缺省返回空", () => {
  const boss = recommendPicksForTurn([userTurn("今天心情不好，被老板骂了")], "angry");
  assert.ok(boss.length >= 1 && boss.length <= 2);
  assert.deepEqual(boss.map((r) => r.id).sort(), ["pick-boss-1", "pick-boss-2"]);
  for (const r of boss) {
    assert.ok(r.title && r.summary);
    assert.ok(r.answerCount >= 2);
    assert.ok(r.totalVotes > 0);
    assert.ok(r.url.startsWith("https://www.zhihu.com/question/"));
  }
  const betray = recommendPicksForTurn([userTurn("我被朋友背刺了，心里特别难受")], "betrayed");
  assert.ok(betray.length >= 1 && betray.every((r) => r.id.startsWith("pick-betray-")));
  const partner = recommendPicksForTurn([userTurn("和对象吵架了，心里堵得慌")], "heartbreak");
  assert.ok(partner.length >= 1 && partner.every((r) => r.id.startsWith("pick-partner-")));
  const anxious = recommendPicksForTurn([userTurn("最近天天焦虑内耗，睡也睡不好")], "anxious");
  assert.ok(anxious.length >= 1 && anxious.every((r) => r.id.startsWith("pick-anxious-")));
  // 追问轮没有关键词：情绪 + 最近上下文仍命中同主题。
  const follow = recommendPicksForTurn(
    [userTurn("今天心情不好，被老板骂了"), { speaker: "shiba", text: "摇摇站你这边！" }, userTurn("有什么办法吗")],
    "angry",
  );
  assert.deepEqual(follow.map((r) => r.id).sort(), ["pick-boss-1", "pick-boss-2"]);
  // 纯日常闲聊、无关键词泛情绪：物理缺省，不硬推。
  assert.deepEqual(recommendPicksForTurn([userTurn("今天窗外的云很好看。")], "neutral"), []);
  assert.deepEqual(recommendPicksForTurn([userTurn("好烦，破防了")], "angry"), []);
  // 排除当前正在读的同一篇文章。
  const readingTitle = findCompanionPickTopic("pick-boss-1").title;
  const excluded = recommendPicksForTurn([userTurn("今天心情不好，被老板骂了")], "angry", readingTitle);
  assert.ok(excluded.length >= 1 && excluded.every((r) => r.id !== "pick-boss-1"));
});

test("今日热榜关键词补充：聊到热榜话题时看山也能递出真实帖子", () => {
  const hot = recommendPicksForTurn([userTurn("黄渤最近是不是没戏拍了？")], "neutral");
  assert.equal(hot.length, 1);
  const topic = findCompanionPickTopic(hot[0].id);
  assert.ok(topic && topic.title.includes("黄渤"));
});

test("Layer 4 物理缺省：匹配到才注入「看山刚在知乎翻到的相关帖子」，否则省略字段", () => {
  const drama = JSON.parse(petMessages(reader("今天心情不好，被老板骂了"))[1].content);
  const field = drama["看山刚在知乎翻到的相关帖子"];
  assert.ok(Array.isArray(field) && field.length >= 1);
  for (const ref of field) assert.ok(findCompanionPickTopic(ref.id), ref.id);
  const casual = JSON.parse(petMessages(reader("今天窗外的云很好看。"))[1].content);
  assert.ok(!("看山刚在知乎翻到的相关帖子" in casual));
  // 证据核查轮保持纯净契约，不注入荐帖。
  const fact = {
    mode: "reader",
    turns: [{ speaker: "user", text: "猫头鹰，作者写了什么？" }],
    reading: { title: "门外", excerpt: "门外传来一声汪！" },
  };
  const factMsg = JSON.parse(petMessages(fact)[1].content);
  assert.ok(!("看山刚在知乎翻到的相关帖子" in factMsg));
});

test("R1 只抛结果：摇摇护短 → 圆咕自然追问经过 → 看山真实知乎荐帖（recommendations 可点开真实话题）", () => {
  const b = cabin.say(newBook(), key, "今天心情不好，被老板骂了", at + 1);
  const line = pets(b);
  assert.equal(line[0].speaker, "shiba");
  const owl = line.find((t) => t.speaker === "owl");
  const kanshan = line.find((t) => t.speaker === "kanshan");
  assert.ok(owl && kanshan);
  assert.ok(line.indexOf(owl) < line.indexOf(kanshan));
  assert.match(owl.text, /[？?]/);
  assert.match(owl.text, /经过|原因|怎么回事|因为啥|发生什么/);
  assert.doesNotMatch(owl.text, /原因还没讲|先不急着替对方开脱/);
  assert.match(kanshan.text, /知乎/);
  assert.match(kanshan.text, /推荐|帖子/);
  assert.doesNotMatch(kanshan.text, /记在茶边|不催你往下说/);
  assert.ok(Array.isArray(kanshan.recommendations) && kanshan.recommendations.length >= 1);
  for (const ref of kanshan.recommendations) {
    const topic = findCompanionPickTopic(ref.id);
    assert.ok(topic, ref.id);
    assert.ok(topic.answers.length >= 2);
    assert.equal(ref.title, topic.title);
    assert.equal(ref.answerCount, topic.answers.length);
  }
});

test("R2 追问办法：圆咕直接给明天能用的实招，不再重复问发生了什么", () => {
  const first = cabin.say(newBook(), key, "今天心情不好，被老板骂了", at + 1);
  const b = cabin.say(first, key, "有什么办法吗", at + 2);
  const owl = pets(b).slice(-3).find((t) => t.speaker === "owl");
  assert.ok(owl);
  assert.match(owl.text, /明天|先|写|发|留痕/);
  assert.doesNotMatch(owl.text, /发生什么|因为啥|讲讲经过/);
});

test("R2 讲清经过：他自己改需求还当众甩锅 → 圆咕给群里留痕真招", () => {
  const first = cabin.say(newBook(), key, "今天心情不好，被老板骂了", at + 1);
  const b = cabin.say(first, key, "他自己改需求还当众甩锅，有什么办法吗", at + 2);
  const line = pets(b).slice(-3);
  const owl = line.find((t) => t.speaker === "owl");
  assert.ok(owl);
  assert.match(owl.text, /留痕|群里|写/);
  assert.doesNotMatch(owl.text, /发生什么|因为啥/);
  assert.ok(line.some((t) => t.speaker === "purr_cat"));
});

for (const [label, text, theme, prefix] of [
  ["背刺", "我被朋友背刺了，心里特别难受", "betrayed", "pick-betray-"],
  ["对象敷衍", "和对象吵架了，心里堵得慌", "heartbreak", "pick-partner-"],
  ["焦虑内耗", "最近天天焦虑内耗，睡也睡不好", "anxious", "pick-anxious-"],
]) {
  test(`R1/R2 ${label}：圆咕自然追问 → 看山真实荐帖；追问办法后圆咕直接拆局`, () => {
    const b = cabin.say(newBook(), key, text, at + 1);
    assert.equal(b.threads[0].conversation.emotion, theme);
    const line = pets(b);
    const owl = line.find((t) => t.speaker === "owl");
    const kanshan = line.find((t) => t.speaker === "kanshan");
    assert.ok(owl && kanshan, `${label} R1 relay`);
    assert.match(owl.text, /[？?]/);
    assert.match(owl.text, /经过|发生什么|怎么/);
    assert.match(kanshan.text, /知乎/);
    assert.match(kanshan.text, /推荐|帖子/);
    assert.ok(kanshan.recommendations?.length >= 1, `${label} recommendations`);
    assert.ok(kanshan.recommendations.every((r) => r.id.startsWith(prefix)));
    const b2 = cabin.say(b, key, "有什么办法吗", at + 2);
    const owl2 = pets(b2).slice(-3).find((t) => t.speaker === "owl");
    assert.ok(owl2, `${label} R2 owl`);
    assert.match(owl2.text, /明天|先|可以|试着|写|发|挑|问|看/);
    assert.doesNotMatch(owl2.text, /发生什么|讲讲经过/);
  });
}

test("在线：服务端自动把真实 picks 挂到看山 reply，referencedPostIds 只信真实池子", async () => {
  const p = reader("今天心情不好，被老板骂了");
  const base = [
    { speaker: "shiba", text: "被老板骂了？摇摇先替你炸毛！", sticker: "yaoyao_fierce" },
    { speaker: "owl", text: "到底因为啥骂你？讲讲经过，我帮你拆！", sticker: "yuangu_smirk" },
    { speaker: "kanshan", text: "我在知乎给你找了几篇相关的帖子推荐，点下面咱一起读。", sticker: "kanshan_note" },
  ];
  const r = await ask(p, { replies: base });
  const k = r.replies.find((x) => x.speaker === "kanshan");
  assert.ok(k.recommendations?.length >= 1);
  assert.ok(k.recommendations.every((ref) => findCompanionPickTopic(ref.id)));
  // reply 与 replies[0] 完全兼容，非看山条目不挂载。
  assert.equal(r.speaker, "shiba");
  assert.equal(r.text, r.replies[0].text);
  assert.ok(!r.replies[0].recommendations);
  // 模型给出真实池子里的 id → 按它过滤。
  const filtered = await ask(p, { replies: base, referencedPostIds: ["pick-boss-2"] });
  assert.deepEqual(
    filtered.replies.find((x) => x.speaker === "kanshan").recommendations.map((x) => x.id),
    ["pick-boss-2"],
  );
  // 模型自编 id/URL → 绝不信任，回落到服务端真实匹配。
  const forged = await ask(p, { replies: base, referencedPostIds: ["pick-boss-999", "https://evil.example"] });
  const forgedK = forged.replies.find((x) => x.speaker === "kanshan");
  assert.ok(forgedK.recommendations.length >= 1);
  assert.ok(forgedK.recommendations.every((ref) => findCompanionPickTopic(ref.id)));
  // 单条看山回复也挂载。
  const single = await ask(p, { replies: [base[2]] });
  assert.equal(single.speaker, "kanshan");
  assert.ok(single.recommendations?.length >= 1);
  // 没有看山 → 不挂载。
  const noK = await ask(p, { replies: base.slice(0, 2) });
  assert.ok(noK.replies.every((x) => !x.recommendations));
  // 日常闲聊单轮 → 不挂载。
  const casual = await ask(reader("今天窗外的云很好看。"), { speaker: "kanshan", text: "云是挺好看的。" });
  assert.ok(!casual.recommendations);
});

test("recommendations 原封不动写入 Turn：settleSpeech / appendRelayReply 透传", () => {
  const ref = recommendPicksForTurn([userTurn("今天心情不好，被老板骂了")], "angry")[0];
  const start = cabin.startSpeech(newBook(), key, "今天心情不好，被老板骂了", at + 1, true);
  const settled = cabin.settleSpeech(
    start.book, key, start.anchor,
    { speaker: "kanshan", text: "我在知乎给你找了几篇帖子推荐。", recommendations: [ref] },
    at + 2, "model",
  );
  assert.deepEqual(last(settled).recommendations, [ref]);
  const relayed = cabin.appendRelayReply(
    settled, key,
    { speaker: "kanshan", text: "点下面咱一起读。", recommendations: [ref] },
    at + 3, "model",
  );
  assert.deepEqual(last(relayed).recommendations, [ref]);
});

// ---------------------------------------------------------------------------
// V4.1：看山专属「话题延伸官（收口开门）」编排 + 失业/低谷线索补全。
// ---------------------------------------------------------------------------

const burnoutLine = "哎，好累，真的受不了了，又失业了感觉人生没有希望了";

test("V4.1 看山灵魂卡：话题延伸官 + 收口开门本能，单气泡 prompt 仍 < 2600", () => {
  assert.match(PERSONAS.kanshan, /话题延伸/);
  assert.match(PERSONAS.kanshan, /收口开门/);
  assert.match(PERSONAS.kanshan, /领读官/);
  assert.match(PERSONAS.kanshan, /刘看山（看山）/);
  assert.doesNotMatch(
    PERSONAS.kanshan,
    /沏一壶温茶|茶边|还需核实的是没给出的原因|别附赠问法|黑名单|严禁/,
  );
  // 单气泡契约：无论是否注入全部灵魂卡，prompt 总长都远低于 2600。
  for (const text of ["今天有点累，只想有人听。", "今天窗外的云很好看。"]) {
    const prompt = petMessages(reader(text))[0].content;
    assert.ok(prompt.length < 2600, `single-bubble prompt ${prompt.length} should stay < 2600`);
  }
});

test("V4.1 dramaSystem：话题延伸交给看山 + 示例四复刻失业崩溃原句，看山第三位收口开门", () => {
  const prompt = petMessages(reader(burnoutLine))[0].content;
  assert.match(prompt, /话题延伸交给看山/);
  assert.match(prompt, /收口开门/);
  assert.match(prompt, /示例四/);
  assert.ok(prompt.includes(burnoutLine), "示例四复刻用户原句");
  const fewShots = prompt
    .split("\n")
    .filter((l) => l.trim().startsWith('{"replies"'))
    .map((l) => JSON.parse(l));
  assert.ok(fewShots.every((o) => Array.isArray(o.replies)), "所有 few-shot 合法单行 JSON");
  const four = fewShots.find(
    (o) =>
      o.replies.length === 3 &&
      o.replies[0].speaker === "purr_cat" &&
      o.replies[1].speaker === "owl" &&
      o.replies[2].speaker === "kanshan",
  );
  assert.ok(four, "示例四：看山接第三位收口开门");
  assert.deepEqual(four.replies.map((x) => x.speaker), ["purr_cat", "owl", "kanshan"]);
  assert.deepEqual(
    four.replies.map((x) => x.sticker),
    ["nuonuo_comfort", "yuangu_smirk", "kanshan_note"],
  );
  assert.match(four.replies[0].text, /撑不住|难熬/);
  assert.match(four.replies[1].text, /切小|过渡岗/);
  assert.match(four.replies[2].text, /空窗期|过来人/);
  assert.match(four.replies[2].text, /老本行/);
  assert.match(four.replies[2].text, /过渡/);
  // 原有示例一/二/三保持不动，旧禁词零残留。
  for (const label of ["示例一", "示例二", "示例三"]) assert.match(prompt, new RegExp(label));
  assert.doesNotMatch(
    prompt,
    /沏一壶温茶|茶边|还需核实的是没给出的原因|别附赠问法|黑名单|严禁|喝口热的|早点躺下|先不急着讲道理|你的感受很正常|换位思考|你觉得呢/,
  );
});

test("V4.1 失业/低谷原句：负面情绪 + drama 接力 + 看山精准递真实知乎帖；日常累仍单气泡", async () => {
  assert.ok(isNegativeEmotion(detectEmotion(burnoutLine)), "失业崩溃原句应命中负面情绪");
  assert.equal(detectEmotion(burnoutLine), "hurt");
  const p = reader(burnoutLine);
  assert.equal(planPetTurn(p).drama, true);
  const picks = recommendPicksForTurn([userTurn(burnoutLine)], detectEmotion(burnoutLine));
  assert.ok(picks.length >= 1 && picks.length <= 2, `picks ${picks.length}`);
  assert.ok(picks.every((r) => r.id.startsWith("pick-anxious-")), "应命中精神内耗/职场低谷真实帖");
  for (const r of picks) assert.ok(findCompanionPickTopic(r.id), r.id);
  // Layer 4 物理注入：drama 用户消息里真的递出这些帖子。
  const payload = JSON.parse(petMessages(p)[1].content);
  const field = payload["看山刚在知乎翻到的相关帖子"];
  assert.ok(Array.isArray(field) && field.length >= 1);
  assert.ok(field.every((ref) => ref.id.startsWith("pick-anxious-")));
  // 每个低谷/失业线索都能独立命中负面情绪。
  for (const cue of ["受不了", "撑不住", "没有希望", "没希望", "丢了工作", "失业", "被裁", "裁员", "低谷"]) {
    assert.ok(isNegativeEmotion(detectEmotion(cue)), cue);
  }
  // 守卫：「有点累」绝不被新线索吞掉，仍是中性单气泡陪伴。
  const tired = "今天有点累，只想有人听。";
  assert.equal(detectEmotion(tired), "neutral");
  const tp = reader(tired);
  assert.equal(planPetTurn(tp).drama, false);
  let sent;
  await ask(tp, { speaker: "purr_cat", text: "我在这儿听着。" }, (b) => (sent = b));
  assert.equal(sent.max_tokens, 400);
});
