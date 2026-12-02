import test from "node:test";
import assert from "node:assert/strict";
import * as cabin from "../src/lib/companion.ts";
import { readTurn, detectEmotion, isNegativeEmotion } from "../src/lib/turn-intent.ts";
import { planPetTurn } from "../src/lib/pet-turn-plan.ts";
import { requestPetReply } from "../src/lib/pet-model.ts";
import { petMessages } from "../src/lib/pet-personas.ts";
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
  assert.equal(sent.max_tokens, 700);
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

test("负面轮系统提示词内置黑名单禁令、三拍接力与 few-shot 群聊示例", () => {
  const prompt = petMessages(reader("今天心情不好，被老板骂了"))[0].content;
  assert.match(prompt, /replies/);
  assert.match(prompt, /喝口热的|早点躺下|先不急着讲道理/);
  assert.match(prompt, /接力|三拍/);
  assert.match(prompt, /老板/);
  assert.match(prompt, /当众/);
  assert.match(prompt, /拌嘴|搭腔/);
  assert.match(prompt, /140/);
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
