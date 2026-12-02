import test from "node:test";
import assert from "node:assert/strict";

import {
  STORAGE_KEYS,
  STORAGE_KEY_LIST,
  addJournal,
  getDiaryDays,
  clipToToday,
  getJournal,
  localDateKey,
  saveDiaryDay,
  upsertTodayDiary,
} from "../src/lib/storage.ts";
import { buildDiarySummary, diaryDateLabel } from "../src/lib/diary-summary.ts";
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  exportDiaryCardPng,
  renderDiaryCardCanvas,
  roundedRectPath,
  wrapCjkText,
} from "../src/lib/diary-card.ts";

const store = new Map();
let events = 0;
globalThis.window = {
  localStorage: {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  },
  dispatchEvent() {
    events += 1;
  },
};

const at = (month, day, hour = 12) => new Date(2026, month - 1, day, hour, 0, 0).getTime();

test("old journal entries still load, and the new optional fields survive unchanged", () => {
  store.set(
    "fr.journalCats",
    JSON.stringify([
      {
        id: "old",
        createdAt: at(12, 1, 9),
        topicTitle: "旧的一页",
        oneLineTakeaway: "先留一个问题。",
        microAction: "写下一行。",
        catBadgeTheme: "compass_orange",
        catBadgeName: "夹着书签的橘猫",
        sources: [],
        keepsake: { speaker: "purr_cat", text: "今天先到这里。" },
      },
      {
        id: "new",
        createdAt: at(12, 1, 10),
        topicTitle: "今天",
        oneLineTakeaway: "读到一句想留的话。",
        microAction: "抄下来。",
        catBadgeTheme: "cyber_gpu",
        catBadgeName: "头顶显卡的赛博布偶猫",
        sources: [],
        emotionTags: ["松弛"],
        reflection: "明天再翻一页。",
        sourceTitle: "一页笔记",
        petStamp: { speaker: "owl", label: "圆咕盖章", note: "这两样先分开。" },
      },
      {
        id: "bad",
        createdAt: at(12, 1, 11),
        topicTitle: "坏掉的印章",
        oneLineTakeaway: "",
        microAction: "",
        catBadgeTheme: "cocoa_ragdoll",
        catBadgeName: "",
        sources: [],
        keepsake: { speaker: "dragon", text: "不应该存在" },
      },
    ]),
  );

  const list = getJournal();
  assert.equal(list.length, 3);
  assert.equal(list[0].keepsake.speaker, "purr_cat");
  assert.deepEqual(list[1].emotionTags, ["松弛"]);
  assert.equal(list[1].reflection, "明天再翻一页。");
  assert.equal(list[1].sourceTitle, "一页笔记");
  assert.deepEqual(list[1].petStamp, { speaker: "owl", label: "圆咕盖章", note: "这两样先分开。" });
  assert.equal(list[2].keepsake, undefined);

  const added = addJournal(
    {
      topicTitle: "新的一页",
      oneLineTakeaway: "留一句话。",
      microAction: "喝口水。",
      catBadgeTheme: "cyber_gpu",
      catBadgeName: "赛博布偶猫",
      sources: [],
      emotionTags: ["期待"],
      reflection: "先到这里。",
      sourceTitle: "两张书签",
      petStamp: { speaker: "purr_cat", label: "糯糯盖章", note: "你已经很认真了。" },
    },
    "fixed-id",
  );
  assert.equal(added[0].id, "fixed-id");
  assert.deepEqual(added[0].emotionTags, ["期待"]);
  assert.equal(added[0].petStamp.speaker, "purr_cat");
});

test("diary days live under fr.diaryDays.v1, merge today, and never disturb fr.journalCats", () => {
  assert.equal(STORAGE_KEYS.diaryDays, "fr.diaryDays.v1");
  assert.ok(STORAGE_KEY_LIST.includes("fr.diaryDays.v1"));
  assert.deepEqual(getDiaryDays(), []);

  const first = upsertTodayDiary({
    quote: "  最后那张只有铅笔写的一行字。  ",
    emotionTags: [" 松弛 ", "松弛", "期待", 7],
    reflection: "今天先到这里。",
    petStamp: { speaker: "purr_cat", label: "糯糯盖章", note: "你已经很认真了。" },
    readingCount: 2,
  });
  assert.equal(first.date, localDateKey());
  assert.equal(first.quote, "最后那张只有铅笔写的一行字。");
  assert.deepEqual(first.emotionTags, ["松弛", "期待"]);
  assert.equal(first.petStamp.label, "糯糯盖章");
  assert.equal(getDiaryDays().length, 1);

  const merged = upsertTodayDiary({ reflection: "明天再翻一页。" });
  assert.equal(merged.quote, first.quote, "a later patch keeps earlier fields");
  assert.equal(merged.reflection, "明天再翻一页。");
  assert.deepEqual(merged.emotionTags, ["松弛", "期待"]);
  assert.equal(getDiaryDays().length, 1);

  saveDiaryDay({ date: "2026-11-30", updatedAt: at(11, 30, 21), quote: "旧的一天", emotionTags: ["安静"] });
  saveDiaryDay({
    date: "2026-11-30",
    updatedAt: at(11, 30, 22),
    quote: "改过的旧的一天",
    emotionTags: ["安静", "回望"],
  });
  const days = getDiaryDays();
  assert.deepEqual(days.map((day) => day.date), ["2026-11-30", localDateKey()]);
  assert.equal(days[0].quote, "改过的旧的一天");
  assert.deepEqual(days[0].emotionTags, ["安静", "回望"]);

  const before = getDiaryDays().length;
  saveDiaryDay({ date: "2026-02-30", updatedAt: 1, quote: "不存在的日期" });
  assert.equal(getDiaryDays().length, before, "invalid calendar dates are ignored");
  assert.ok(events > 0, "storage events still notify listeners");
});

test("the local summary counts readings, ranks moods and collects pet stamps without a model", () => {
  const day = {
    date: "2026-12-01",
    updatedAt: at(12, 1, 23),
    quote: "最后那张只有铅笔写的一行字：下次翻到这一页，我想记起哪一件事？",
    sourceTitle: "一页笔记，什么时候才算读完？",
    emotionTags: ["松弛", "期待"],
    reflection: "今天先到这里，明天再翻一页。",
    petStamp: { speaker: "purr_cat", label: "糯糯盖章", note: "你已经很认真了。" },
  };
  const history = [
    { readAt: at(12, 1, 9), title: "第一篇" },
    { readAt: at(12, 1, 15), title: "第二篇" },
    { readAt: at(12, 2, 9), title: "明天的一篇" },
  ];
  const journal = [
    {
      id: "j1",
      createdAt: at(12, 1, 20),
      topicTitle: "一起读",
      oneLineTakeaway: "",
      microAction: "",
      catBadgeTheme: "compass_orange",
      catBadgeName: "",
      sources: [],
      emotionTags: ["松弛", "疲惫"],
      petStamp: { speaker: "owl", label: "圆咕盖章", note: "这两样先分开。" },
    },
  ];

  const summary = buildDiarySummary(day, history, journal);
  assert.equal(summary.readingCount, 2);
  assert.deepEqual(summary.topTags[0], { tag: "松弛", count: 2 });
  assert.deepEqual(
    summary.topTags.map((tag) => tag.tag).sort(),
    ["期待", "疲惫", "松弛"].sort(),
  );
  assert.equal(summary.petNotes.length, 2);
  assert.deepEqual(summary.petNotes[0], {
    speaker: "purr_cat",
    stamp: "糯糯盖章",
    text: "你已经很认真了。",
  });
  assert.match(summary.headline, /12月1日/);
  assert.match(summary.headline, /松弛/);
  const lines = summary.lines.join("\n");
  assert.match(lines, /一页笔记，什么时候才算读完？/);
  assert.match(lines, /你写下：今天先到这里/);
  assert.match(lines, /今天认领的心情：/);
  assert.match(lines, /今天翻过 2 篇/);

  // An explicit count wins; a quiet day still gets warm copy.
  const quiet = buildDiarySummary({ date: "2026-12-03", updatedAt: 0, readingCount: 0 }, history, []);
  assert.equal(quiet.readingCount, 0);
  assert.match(quiet.headline, /在窗边坐了一会儿/);
  assert.match(quiet.lines.join(""), /坐一会儿也算数/);
  assert.equal(diaryDateLabel("2026-12-01"), "12月1日");
  assert.equal(diaryDateLabel("not-a-date"), "not-a-date");
});

function fakeCanvas() {
  const calls = [];
  const texts = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    shadowColor: "",
    shadowBlur: 0,
    shadowOffsetY: 0,
    globalAlpha: 1,
    save() {},
    restore() {},
    scale(x, y) {
      calls.push(["scale", x, y]);
    },
    translate() {},
    rotate() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {
      calls.push("quadraticCurveTo");
    },
    arc() {},
    ellipse() {},
    fill() {},
    stroke() {},
    fillRect() {},
    createRadialGradient() {
      return { addColorStop() {} };
    },
    measureText(value) {
      return { width: Array.from(value).length * 10 };
    },
    fillText(value, x, y) {
      texts.push({ value, x, y });
    },
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext(kind) {
      assert.equal(kind, "2d");
      return ctx;
    },
    toDataURL(kind) {
      assert.equal(kind, "image/png");
      return "data:image/png;base64,FAKE-CARD";
    },
  };
  return {
    ctx,
    canvas,
    texts,
    calls,
    doc: {
      createElement(tag) {
        assert.equal(tag, "canvas");
        return canvas;
      },
    },
  };
}

test("CJK wrapping is manual, measured and keeps punctuation off the line start", () => {
  const measure = (value) => Array.from(value).length * 10;
  assert.deepEqual(wrapCjkText("今天读了一页很喜欢的书", 50, measure, 3), [
    "今天读了一",
    "页很喜欢的",
    "书",
  ]);

  const punctuation = wrapCjkText("一二三四五六。七八九十", 60, measure, 2);
  assert.ok(!punctuation.some((line) => line.startsWith("。")), punctuation.join("|"));

  const opener = wrapCjkText("一二三四五「六七八", 50, measure, 2);
  assert.ok(!opener.some((line) => line.endsWith("「")), opener.join("|"));

  const clipped = wrapCjkText("这是一段很长很长很长的摘句，需要被收在卡片里。".repeat(2), 60, measure, 2);
  assert.equal(clipped.length, 2);
  assert.match(clipped[1], /…$/);
  assert.deepEqual(wrapCjkText("   ", 50, measure, 2), []);
});

test("the diary card renders a 4:5 crisp PNG with no buttons and a custom rounded rect", () => {
  const day = {
    date: "2026-12-01",
    updatedAt: at(12, 1, 23),
    quote: "最后那张只有铅笔写的一行字：下次翻到这一页，我想记起哪一件事？",
    sourceTitle: "一页笔记，什么时候才算读完？",
    emotionTags: ["松弛", "期待"],
    reflection: "今天先到这里，明天再翻一页。",
    petStamp: { speaker: "purr_cat", label: "糯糯盖章", note: "你已经很认真了。" },
  };
  const summary = buildDiarySummary(day, [], []);
  const { canvas, ctx, texts, calls, doc } = fakeCanvas();

  roundedRectPath(ctx, 0, 0, 100, 50, 12);
  assert.ok(calls.includes("quadraticCurveTo"), "rounding is drawn without ctx.roundRect");
  assert.equal(ctx.roundRect, undefined);

  const rendered = renderDiaryCardCanvas({ day, summary }, doc);
  assert.equal(rendered, canvas);
  assert.equal(canvas.width, CARD_WIDTH);
  assert.equal(canvas.height, CARD_HEIGHT);
  assert.equal(CARD_WIDTH / CARD_HEIGHT, 0.8);
  assert.ok(calls.some((call) => Array.isArray(call) && call[0] === "scale" && call[1] === 2 && call[2] === 2));
  assert.ok(texts.some((line) => line.value.includes("毛茸茸圆桌 · 糯糯手账")));
  assert.ok(texts.some((line) => line.value.includes("12月1日")));
  assert.ok(texts.some((line) => line.value.includes("心情：")));
  assert.ok(texts.some((line) => line.value.includes("糯糯盖章")));
  assert.ok(texts.some((line) => line.value.includes("读过 0 篇")));
  assert.ok(!texts.some((line) => /下载|保存|分享|按钮/.test(line.value)));

  assert.equal(exportDiaryCardPng({ day, summary }, doc), "data:image/png;base64,FAKE-CARD");
  assert.throws(
    () => renderDiaryCardCanvas({ day, summary }),
    /diary_card_requires_dom/,
    "Node has no document and must fail loudly rather than crash on a global",
  );
});
test("direct clips retain earlier quotes and deduplicate the selected passage", () => {
  const mark = {sourceId:"clip",url:"/?sample=clip",title:"文章",author:"编辑",origin:"sample",start:0,excerpt:"先坐下。",before:"",after:""};
  clipToToday(mark); clipToToday({...mark, start:4, excerpt:"慢慢读。"}); clipToToday(mark);
  const day = getDiaryDays().find(d => d.date === localDateKey());
  assert.deepEqual(day.clips.map(m=>m.excerpt), ["慢慢读。","先坐下。"]);
  assert.equal(day.quote,mark.excerpt);
});

test("two answers with normalized variants of one title count as one topic", () => {
  const day = { date: "2026-12-01", updatedAt: 0, readingCount: 2 };
  const rows = ["  什么是ＡＩ？", "什么是AI?  "].map((title, i) => ({ title, url: `/answer/${i}`, readAt: at(12, 1) }));
  assert.equal(buildDiarySummary(day, rows).readingCount, 1);
  assert.equal(buildDiarySummary(day, []).readingCount, 2, "legacy count when trail unavailable");
});
