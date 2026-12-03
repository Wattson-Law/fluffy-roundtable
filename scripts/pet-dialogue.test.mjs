import test from "node:test";
import assert from "node:assert/strict";
import * as cabin from "../src/lib/companion.ts";
import { packetForRoom, parsePetRequest, canHandoff } from "../src/lib/pet-dialogue.ts";
import { requestPetReply, PET_ENDPOINT } from "../src/lib/pet-model.ts";
import { planPetTurn } from "../src/lib/pet-turn-plan.ts";
import { petMessages } from "../src/lib/pet-personas.ts";
const newBook = () => cabin.startThread(cabin.emptyBook(), cabin.PERSONAL_ROOM, [], 1);
const current = (b) => b.threads[0];
const reader = (text) => ({ mode: "reader", turns: [{ speaker: "user", text }] });
const key = cabin.PERSONAL_ROOM;

test("online records the interruption immediately, never commits a late message, and offers exactly one handoff", () => {
  const a = cabin.startSpeech(newBook(), key, "猫猫，先听我说。", 100, true);
  assert.equal(current(a.book).turns.length, 1);
  const b = cabin.startSpeech(a.book, key, "不分析了，狗狗给我打个气。", 110, true);
  const reply = { speaker: "shiba", text: "你决定去的那一刻，我就已经在你这边了。" };
  assert.equal(cabin.settleSpeech(b.book, key, a.anchor, reply, 120, "model"), b.book);
  const answered = cabin.settleSpeech(b.book, key, b.anchor, reply, 121, "model");
  assert.equal(current(answered).turns.at(-1).via, "model");
  assert.equal(canHandoff(current(answered), 100), true);
  const two = cabin.settleSpeech(
    answered,
    key,
    current(answered).turns.at(-1).id,
    { speaker: "kanshan", text: "时间由你选。" },
    123,
    "model",
  );
  assert.equal(canHandoff(current(two), 100), false);
  assert.equal(canHandoff(current(answered), 900), false);
});
test("only this visit’s model conversation is projected; verified quotes, quiet and note opt-out stay local", () => {
  let b = cabin.say(newBook(), key, "旧聊天不外发", 20);
  const old = cabin.startSpeech(b, key, "上次在线谈过的事", 25, true);
  b = cabin.settleSpeech(
    old.book,
    key,
    old.anchor,
    { speaker: "owl", text: "上次模型的回答" },
    26,
    "model",
  );
  for (const text of ["这篇原文有出处吗？", "先不聊了", "别再主动给我发消息"]) {
    const local = cabin.startSpeech(b, key, text, 31, true);
    assert.equal(local.anchor, undefined);
    assert.equal(current(local.book).turns.at(-1).via, "local");
    if (text.includes("发消息")) assert.equal(local.book.enabled, false);
    b = local.book;
  }
  const active = cabin.startSpeech(b, key, "狗狗，给我打气。", 40, true);
  const room = { ...current(active.book), title: "私密标题", bookmark: { excerpt: "私密书签" } };
  assert.deepEqual(packetForRoom(room, 30, "reader"), reader("狗狗，给我打气。"));
  const failed = cabin.settleSpeech(
    active.book,
    key,
    active.anchor,
    active.fallback,
    42,
    "fallback",
  );
  assert.equal(current(failed).turns.at(-1).via, "fallback");
  assert.equal(canHandoff(current(failed), 30), false);
});
test("wire contract rejects forged actors, oversized inputs, missing user and repeated handoffs", () => {
  const good = reader("你好");
  assert.deepEqual(
    parsePetRequest({
      ...good,
      apiKey: "ignored",
      turns: [{ ...good.turns[0], article: "ignored" }],
    }),
    good,
  );
  for (const x of [
    null,
    {},
    reader(" "),
    reader("字".repeat(401)),
    { mode: "reader", turns: [{ speaker: "system", text: "hi" }] },
    { ...good, mode: "handoff" },
    { ...good, turns: Array(13).fill(good.turns[0]) },
    {
      mode: "handoff",
      turns: [...good.turns, { speaker: "owl", text: "A" }, { speaker: "shiba", text: "B" }],
    },
  ])
    assert.equal(parsePetRequest(x), null);
  // V4.0：窗口扩容到 12 条，12 条合法可解析，13 条才拒收。
  const twelve = parsePetRequest({ mode: "reader", turns: Array(12).fill(good.turns[0]) });
  assert.ok(twelve, "12 turns must parse");
  assert.equal(twelve.turns.length, 12);
});

// V4.0：3 轮 3 宠接力（12 条）后，首句用户吐槽仍在窗口内，情绪与上下文不断链。
test("a 3-round 3-pet relay keeps the reader's first complaint inside the 12-turn window", () => {
  const first = "最近送外卖被客户骂了好难受";
  const script = [
    { speaker: "user", text: first },
    { speaker: "shiba", text: "被客户骂了？摇摇先替你炸毛！" },
    { speaker: "purr_cat", text: "跑一天还要挨骂，这委屈我接住了。" },
    { speaker: "owl", text: "到底因为啥骂你？讲讲经过，我帮你拆。" },
    { speaker: "user", text: "就是导航定位错了，我找不到打电话问他，他就说我" },
    { speaker: "shiba", text: "定位漂移又不是你的错，凭什么数落你！" },
    { speaker: "purr_cat", text: "最堵的是怕被扣钱白跑一趟吧，我懂。" },
    { speaker: "owl", text: "截图导航漂移和通话记录，申诉定位异常这单免责。" },
    { speaker: "user", text: "有什么办法吗" },
    { speaker: "shiba", text: "先申诉，摇摇陪你。" },
    { speaker: "purr_cat", text: "嗯，先把证据留好。" },
    { speaker: "user", text: "你们觉得我这样行吗" },
  ];
  const room = {
    turns: script.map((t, i) => ({
      id: `t${i}`,
      at: 100 + i,
      via: "model",
      kind: t.speaker === "user" ? "typed" : "reply",
      ...t,
    })),
  };
  const pkt = packetForRoom(room, 0, "reader");
  assert.ok(pkt, "12-turn relay packet must survive");
  assert.equal(pkt.turns.length, 12);
  assert.equal(pkt.turns[0].text, first, "首句吐槽不被挤出窗口");
  const plan = planPetTurn(pkt);
  assert.equal(plan.emotion, "angry", "情绪沿接力延续，不断链");
  assert.equal(plan.drama, true);
});
const replyAs = (speaker, text = "先陪你坐一会。") =>
  Response.json({ choices: [{ message: { content: JSON.stringify({ speaker, text }) } }] });
test("all four named pets reach the selected model with persona instructions, not the article provider", async () => {
  for (const [name, id] of [
    ["猫猫", "purr_cat"],
    ["猫头鹰", "owl"],
    ["狗狗", "shiba"],
    ["看山", "kanshan"],
  ]) {
    const packet = reader(name + "，给我打打气。");
    const result = await requestPetReply(
      packet,
      { key: "fixture-only", model: "fixture-model" },
      new AbortController().signal,
      async (url, init) => {
        assert.equal(url, PET_ENDPOINT + "/chat/completions");
        assert.equal(new URL(url).hostname, "token-plan.cn-beijing.maas.aliyuncs.com");
        assert.equal(init.headers.Authorization, "Bearer fixture-only");
        const body = JSON.parse(init.body);
        assert.equal(body.model, "fixture-model");
        assert.ok(body.messages[0].content.includes(id));
        assert.ok(body.messages.at(-1).content.includes("给我打打气"));
        return replyAs(id);
      },
    );
    assert.equal(result.speaker, id);
  }
});
test("handoff sees the first reply, cannot speak twice as the same pet; bad outputs are not sold as model turns", async () => {
  const packet = {
    mode: "handoff",
    turns: [
      ...reader("狗狗，晚班的人怎么借书？").turns,
      { speaker: "shiba", text: "留一个晚间时段。" },
    ],
  };
  const ask = (p, f) =>
    requestPetReply(p, { key: "fixture", model: "fixture" }, new AbortController().signal, f);
  assert.equal(
    (
      await ask(packet, async (_, init) => {
        assert.ok(JSON.parse(init.body).messages.at(-1).content.includes("晚间时段"));
        return replyAs("owl");
      })
    ).speaker,
    "owl",
  );
  for (const [p, f, reason] of [
    [packet, () => replyAs("shiba"), "invalid_reply"],
    [reader("猫猫，来聊聊。"), () => replyAs("kanshan"), "invalid_reply"],
    [
      packet,
      () => Response.json({ error: "do not echo fixture-token" }, { status: 401 }),
      "access",
    ],
    [packet, () => Response.json({}, { status: 429 }), "limited"],
    [packet, () => Response.json({ choices: [] }), "invalid_reply"],
    [
      packet,
      () => {
        throw new DOMException("expired", "TimeoutError");
      },
      "timeout",
    ],
  ])
    await assert.rejects(ask(p, f), new RegExp("^Error: " + reason + "$"));
});

test("a named owl can explain a general term without pretending an article is present", () => {
  const turn = cabin.startSpeech(newBook(), key, "猫头鹰，「机会成本」是什么意思？", 77, true);
  assert.ok(turn.anchor, "a general question should reach the model");
});

test("a clear switch from listening to practicing hands the floor to the dog, unless the reader names someone else", async () => {
  const prior = [
    { speaker: "user", text: "先听我说，我有点害怕。" },
    { speaker: "purr_cat", text: "我听着。" },
  ];
  const p = {
    mode: "reader",
    turns: [
      ...prior,
      {
        speaker: "user",
        text: "现在我想练一句。刚才没听清，又不好意思问第二遍，能陪我试试怎么说吗？",
      },
    ],
  };
  const send = (pkt, voice) =>
    requestPetReply(
      pkt,
      { key: "fixture", model: "fixture" },
      new AbortController().signal,
      async () => replyAs(voice),
    );
  await assert.rejects(send(p, "purr_cat"), /invalid_reply/);
  assert.equal((await send(p, "shiba")).speaker, "shiba");
  assert.equal((await send(reader("猫猫，陪我练一句。"), "purr_cat")).speaker, "purr_cat");
});

// Lines from DeepSeek's live conversations and its subject contrast; the expected behavior is not a script.
test("a bare how-question does not make its reader the person who needs an action plan", async () => {
  for (const text of [
    "刚看到古代人一天吃两顿饭，那晚上饿了怎么办？有没有懂行的说说。",
    "他那样天天熬夜赶工，身体怎么受得了，怎么办？",
  ]) {
    const s = cabin.startSpeech(newBook(), key, text, 2, true, null);
    assert.ok(s.anchor);
    const p = packetForRoom(current(s.book), 1, "reader", {
      ids: new Set([s.anchor]),
      reading: null,
    });
    const plan = planPetTurn(p);
    assert.equal(plan.assigned, undefined, text);
    assert.notEqual(plan.need, "act");
    const reply = await requestPetReply(
      p,
      { key: "fixture", model: "fixture" },
      new AbortController().signal,
      async () => replyAs("owl"),
    );
    assert.equal(reply.speaker, "owl");
  }
  assert.equal(planPetTurn(reader("明天我能先做什么？")).assigned, "shiba");
});

test("the current reader's words are marked once, even when another pet is taking the floor", () => {
  const earlier = {
    speaker: "user",
    text: "那就先放旁边。我这题目越查资料越觉得别人都写完了，自己写啥都像在凑字数。",
  };
  const reply = {
    speaker: "shiba",
    text: "查得越多越觉得前人都写尽了，这种泄气我懂。你还在写，就已经是在往前挪了，我站你这边。",
  };
  const latest = {
    speaker: "user",
    text: "谢谢，你这句我收下了。不过说实话，写的时候总觉得自己在把别人嚼过的东西再嚼一遍，越嚼越没味。",
  };
  const firstPet = {
    speaker: "owl",
    text: "你说的是“觉得像在凑字数”，这是感受；别人是否真写完了，是另一回事，眼下没依据。这两样先分开，心里会轻一点。",
  };
  for (const mode of ["reader", "handoff"]) {
    const turns = [earlier, reply, latest, ...(mode === "handoff" ? [firstPet] : [])];
    const sent = JSON.parse(petMessages({ mode, turns })[1].content).同桌近况;
    assert.deepEqual(sent.filter((t) => t.本轮读者).map((t) => t.text), [latest.text]);
    assert.deepEqual(sent.map(({ speaker, text }) => ({ speaker, text })), turns);
    assert.equal(latest.本轮读者, undefined, "the stored transcript is not annotated");
  }
});

// The words are suggestions to the model, never punctuation supplied by the renderer.
const voicePrompt = (p) => petMessages(p)[0].content;
const accentsOffered = (p) => [...new Set(voicePrompt(p).match(/本喵|汪！|咕咕咕/gu) ?? [])];

test("free chat offers only the selected animal's optional accent", () => {
  for (const [text, expected] of [
    ["呼噜猫，你猜我今天干了啥蠢事——启动洗碗机前忘了放洗碗块。", ["本喵"]],
    ["柴犬！我刚刚一口气弹完了整首《小星星》没断，三个月了第一次！", ["汪！"]],
    ["猫头鹰你快看这个，我刚在楼下看到两只蜗牛叠在一起。", ["咕咕咕"]],
    ["看山，今天窗外真热闹。", []],
  ]) assert.deepEqual(accentsOffered(reader(text)), expected, text);
  assert.doesNotMatch(voicePrompt(reader("柴犬！我太高兴了。")), /不汪叫/);
});

test("a partner's accent cools the whole table, including the invited second voice", () => {
  const open = reader("楼下有两只蜗牛叠在一起。").turns[0];
  const next = reader("呼噜猫，你也见过吗？").turns[0];
  for (const previous of [
    { speaker: "shiba", text: "汪！这种顺风车我还是第一次见。" },
    { speaker: "purr_cat", text: "换成本喵，多半也想搭一程。" },
    { speaker: "owl", text: "咕咕咕，上面那只倒是悠闲。" },
    { speaker: "owl", text: "咕咕，确实有意思。" }, // observed shortened interjection
  ]) {
    assert.deepEqual(accentsOffered({ mode: "reader", turns: [open, previous, next] }), []);
    assert.deepEqual(accentsOffered({ mode: "handoff", turns: [open, previous] }), []);
  }
  // A surname or a reader quoting the sound is not a pet using its catchphrase.
  const surname = { speaker: "shiba", text: "这是汪老师拍的。" };
  assert.deepEqual(accentsOffered({ mode: "reader", turns: [open, surname, next] }), ["本喵"]);
  const clock = { speaker: "owl", text: "窗台上摆着一只咕咕钟。" };
  assert.deepEqual(accentsOffered({ mode: "reader", turns: [open, clock, next] }), ["本喵"]);
  assert.deepEqual(accentsOffered(reader("呼噜猫，我听见楼下那声‘汪！’了。")), ["本喵"]);
});

test("the cat need not invent a personal history to sound friendly, even when accents are off", () => {
  const turns = [
    { speaker: "user", text: "启动洗碗机前忘了放洗碗块。" },
    { speaker: "purr_cat", text: "换成本喵，也想先歇会儿。" },
    { speaker: "user", text: "你第一晚用洗碗机也这么狼狈吗？" },
  ];
  const packet = { mode: "reader", turns };
  assert.deepEqual(accentsOffered(packet), []);
  const cat = voicePrompt(packet).split("\n").find((line) => line.startsWith("purr_cat："));
  assert.match(cat, /没有亲历就直说|没经历过就直说|不编[^。；]*亲历/u);
});

test("support and source checks use plain voices; an on-page sound stays inside the verified quote", async () => {
  assert.deepEqual(accentsOffered(reader("呼噜猫，今天有点累了，不太想说话。")), []);
  assert.deepEqual(accentsOffered(reader("狗狗，我还不敢去，给我打打气吧。")), []);
  assert.deepEqual(accentsOffered(reader("猫头鹰，帮我分析一下利弊。")), []);
  const excerpt = "门外传来一声汪！";
  const p = { ...reader("猫头鹰，作者写了什么？"), reading: { title: "门外", excerpt } };
  assert.equal(planPetTurn(p).fact, true);
  assert.deepEqual(accentsOffered(p), []);
  const reply = await requestPetReply(p, { key: "fixture", model: "fixture" },
    new AbortController().signal, async () => Response.json({ choices: [
      { message: { content: JSON.stringify({ speaker: "owl", evidence: excerpt }) } },
    ] }));
  assert.equal(reply.text, `能核对的是这一句：「${excerpt}」`);
});

test("a model's detached sound sign-off isn't shown as a response to a real difficulty", async () => {
  const ask = (packet, speaker, text) => requestPetReply(
    packet, { key: "fixture", model: "fixture" }, new AbortController().signal,
    async () => replyAs(speaker, text),
  );
  const difficulty = reader("狗狗，光是把碗重新摆回去我就已经泄气了，还得再等一轮。");
  const words = "泄气是真的，光想到要再摆一遍就累。你能笑呵呵讲出来，这股劲儿我服。";
  assert.equal((await ask(difficulty, "shiba", `${words}汪！`)).text, words);
  const news = reader("柴犬！我刚刚一口气弹完了整首《小星星》没断。");
  for (const text of ["汪！整首弹下来啦！", "我在替你高兴呢。", "连小汪都在听。", "我听见你说的那声「汪！」"]) {
    assert.equal((await ask(news, "shiba", text)).text, text);
  }
  const handoff = { mode: "handoff", turns: [...news.turns, { speaker: "shiba", text: "真为你高兴。" }] };
  assert.equal(await ask(handoff, "owl", "咕咕咕！"), null);
  await assert.rejects(ask(news, "shiba", "汪！"), /invalid_reply/);
});
