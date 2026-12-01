import test from "node:test";
import assert from "node:assert/strict";

import { beatDelayMs, resolveVibe, splitReplyBeats } from "../src/lib/pet-rhythm.ts";
import {
  STICKERS,
  STICKER_IDS,
  STICKER_MOODS,
  STICKER_SPEAKERS,
  isValidSticker,
  pickFallbackSticker,
  stickerSpeakerFor,
  stickersForSpeaker,
} from "../src/lib/sticker-pack.ts";
import { fullNames, names } from "../src/lib/companion.ts";
import { readTurn } from "../src/lib/turn-intent.ts";
import { PERSONAS, petMessages } from "../src/lib/pet-personas.ts";
import { requestPetReply } from "../src/lib/pet-model.ts";
import { PET_SOUND_IDS, isSoundMuted, playPetSound, setSoundMuted, unlockPetAudio } from "../src/lib/pet-sound.ts";
import {
  DAY_PERIODS,
  getDayPeriod,
  pickLivingDrama,
  pickWindowWhisper,
} from "../src/lib/living-room-scripts.ts";

test("the four companions have new display names while their speaker IDs never move", () => {
  assert.deepEqual(names, {
    purr_cat: "糯糯",
    owl: "圆咕",
    shiba: "摇摇",
    kanshan: "看山",
  });
  assert.equal(fullNames.kanshan, "刘看山");
  assert.equal(fullNames.purr_cat, "糯糯");
  for (const alias of [
    "糯糯",
    "呼噜猫",
    "猫猫",
    "橘猫",
    "圆咕",
    "考据猫头鹰",
    "猫头鹰",
    "摇摇",
    "护短柴犬",
    "柴犬",
    "狗狗",
    "刘看山",
    "看山",
  ]) {
    const expected =
      alias === "糯糯" || alias === "呼噜猫" || alias === "猫猫" || alias === "橘猫"
        ? "purr_cat"
        : alias === "圆咕" || alias === "考据猫头鹰" || alias === "猫头鹰"
          ? "owl"
          : alias === "摇摇" || alias === "护短柴犬" || alias === "柴犬" || alias === "狗狗"
            ? "shiba"
            : "kanshan";
    assert.equal(readTurn(`${alias}，陪我坐一会儿。`).named, expected, alias);
  }
});

test("vibe is cozy for support needs and lively for discussion", () => {
  assert.equal(resolveVibe("support", "ack"), "cozy");
  assert.equal(resolveVibe("discuss", "listen"), "cozy");
  assert.equal(resolveVibe("discuss", "fear"), "cozy");
  assert.equal(resolveVibe("discuss", "encourage"), "cozy");
  assert.equal(resolveVibe("discuss", "quiet"), "cozy");
  assert.equal(resolveVibe("discuss", "weigh"), "lively");
  assert.equal(resolveVibe("reader", "article"), "lively");
  assert.equal(resolveVibe("reader", "summary"), "lively");
});

test("a reply splits into at most two natural beats and never mangles short text or quotes", () => {
  assert.deepEqual(splitReplyBeats("嗯，我在。"), ["嗯，我在。"]);
  assert.deepEqual(splitReplyBeats("   "), []);

  const long = "先把最可能晚下班的那一天挑出来。今天先只弄清这一天就好。";
  const beats = splitReplyBeats(long);
  assert.equal(beats.length, 2);
  assert.equal(beats.join(""), long);
  assert.ok(beats.every((beat) => beat.length >= 6));

  const ellipsis = "这件事我想了很久……也许明天再决定也来得及。";
  const paused = splitReplyBeats(ellipsis);
  assert.equal(paused.length, 2);
  assert.match(paused[0], /……$/);

  const quoted = "他轻轻说「今天先到这里。」然后我们都安静下来。窗外雨还在下。";
  const cut = splitReplyBeats(quoted);
  assert.equal(cut.length, 2);
  assert.doesNotMatch(cut[0], /。」$/, "a quote-internal period is not a beat boundary");

  const onlyQuoted = "他说「今天不去了，明天再说。」我听着，没有急着劝。";
  assert.deepEqual(splitReplyBeats(onlyQuoted), [onlyQuoted]);

  const tooShortOnOneSide = "我想想。今天先这样吧，明天再说。";
  assert.deepEqual(splitReplyBeats(tooShortOnOneSide), [tooShortOnOneSide]);
});

test("cozy beats breathe slower than lively beats", () => {
  assert.equal(beatDelayMs(0, "lively"), 0);
  assert.equal(beatDelayMs(0, "cozy"), 0);
  assert.equal(beatDelayMs(-2, "cozy"), 0);
  assert.ok(beatDelayMs(1, "cozy") > beatDelayMs(1, "lively"));
  assert.ok(beatDelayMs(2, "cozy") > beatDelayMs(1, "cozy"));
});

test("the sticker catalog holds exactly 24 canonical entries with safe assets and sounds", () => {
  assert.equal(STICKERS.length, 24);
  assert.equal(new Set(STICKER_IDS).size, 24);
  assert.equal(STICKER_SPEAKERS.length, 4);
  assert.equal(STICKER_MOODS.length, 6);
  for (const speaker of STICKER_SPEAKERS) {
    const owned = stickersForSpeaker(speaker);
    assert.equal(owned.length, 6, speaker);
    for (const sticker of owned) {
      assert.equal(sticker.id, `${speaker}_${sticker.mood}`);
      assert.equal(sticker.speaker, speaker);
      assert.ok(sticker.label.length > 0);
      assert.ok(sticker.fallbackEmoji.length > 0);
      assert.equal(sticker.assetFile, `stickers/${sticker.id}.webp`);
      assert.ok(PET_SOUND_IDS.includes(sticker.sound), sticker.id);
    }
  }
  assert.ok(isValidSticker("nuonuo_cheer"));
  assert.ok(isValidSticker("kanshan_sleepy"));
  assert.ok(!isValidSticker("nuonuo_angry"));
  assert.ok(!isValidSticker(null));
  assert.equal(pickFallbackSticker("yuangu", "listen").id, "yuangu_listen");
  assert.equal(pickFallbackSticker("purr_cat", "cheer").id, "nuonuo_cheer");
  assert.equal(stickersForSpeaker("shiba").length, 6);
  assert.equal(pickFallbackSticker("yaoyao", "offer").fallbackEmoji.length > 0, true);
  assert.equal(stickerSpeakerFor("purr_cat"), "nuonuo");
  assert.equal(stickerSpeakerFor("owl"), "yuangu");
  assert.equal(stickerSpeakerFor("shiba"), "yaoyao");
  assert.equal(stickerSpeakerFor("kanshan"), "kanshan");
});

test("persona prompts speak the new names, carry the A/B beat and whitelist stickers", () => {
  assert.match(PERSONAS.kanshan, /刘看山（看山）/);
  assert.match(PERSONAS.purr_cat, /^糯糯｜/);
  assert.match(PERSONAS.owl, /^圆咕｜/);
  assert.match(PERSONAS.shiba, /^摇摇｜/);

  const everyone = petMessages({
    mode: "reader",
    turns: [{ speaker: "user", text: "今天窗外的云很好看。" }],
  })[0].content;
  assert.match(everyone, /糯糯/);
  assert.match(everyone, /圆咕/);
  assert.match(everyone, /摇摇/);
  assert.match(everyone, /看山/);
  assert.match(everyone, /节拍偏 A（lively）/);
  assert.match(everyone, /sticker 可选/);
  assert.match(everyone, /nuonuo_cheer/);
  assert.doesNotMatch(everyone, /呼噜猫|考据猫头鹰|护短柴犬/);
  assert.ok(everyone.length < 2600, `system prompt stayed lean (${everyone.length})`);

  const cozy = petMessages({
    mode: "reader",
    turns: [{ speaker: "user", text: "糯糯，今天有点累，只想有人听。" }],
  })[0].content;
  assert.match(cozy, /purr_cat：糯糯/);
  assert.match(cozy, /节拍偏 B（cozy）/);
  assert.match(cozy, /nuonuo_listen/);

  const lively = petMessages({
    mode: "reader",
    turns: [{ speaker: "user", text: "摇摇，帮我分析一下利弊。" }],
  })[0].content;
  assert.match(lively, /shiba：摇摇/);
  assert.match(lively, /节拍偏 A（lively）/);
  assert.match(lively, /yaoyao_wave/);
});

const readerPacket = {
  mode: "reader",
  turns: [{ speaker: "user", text: "今天有点累，只想有人听。" }],
};

test("the model protocol keeps max_tokens 400 and drops unknown stickers without failing", async () => {
  let sent;
  const replyWith = async (payload) =>
    requestPetReply(
      readerPacket,
      { key: "fixture", model: "fixture" },
      new AbortController().signal,
      async (_url, init) => {
        sent = JSON.parse(init.body);
        return Response.json({
          choices: [{ message: { content: JSON.stringify(payload) } }],
        });
      },
    );

  const kept = await replyWith({
    speaker: "purr_cat",
    text: "我在这儿听着，不用急。",
    sticker: "nuonuo_listen",
  });
  assert.equal(kept.text, "我在这儿听着，不用急。");
  assert.equal(kept.sticker, "nuonuo_listen");
  assert.equal(sent.max_tokens, 400);
  assert.deepEqual(sent.response_format, { type: "json_object" });
  assert.equal(sent.messages[0].role, "system");

  const dropped = await replyWith({
    speaker: "purr_cat",
    text: "我在这儿听着，不用急。",
    sticker: "nuonuo_angry",
  });
  assert.equal(dropped.text, "我在这儿听着，不用急。");
  assert.equal(dropped.sticker, undefined);
  assert.ok(!("sticker" in dropped));

  await assert.rejects(
    replyWith({ pass: true }),
    /invalid_reply/,
    "a single-key pass is still only allowed during a handoff",
  );
});

test("living-room dramas follow the clock and stay local, scripted and safe", () => {
  assert.deepEqual(DAY_PERIODS, ["morning", "afternoon", "dusk", "late_night"]);
  const at = (hour) => new Date(2026, 11, 1, hour, 30);
  assert.equal(getDayPeriod(at(7)), "morning");
  assert.equal(getDayPeriod(at(13)), "afternoon");
  assert.equal(getDayPeriod(at(19)), "dusk");
  assert.equal(getDayPeriod(at(23)), "late_night");
  assert.equal(getDayPeriod(at(2)), "late_night");

  for (const period of DAY_PERIODS) {
    const drama = pickLivingDrama(period);
    assert.equal(drama.period, period);
    assert.equal(drama.kind, "script");
    assert.equal(drama.via, "local");
    assert.ok(drama.lines.length >= 3 && drama.lines.length <= 4, period);
    assert.ok(drama.lines.some((line) => line.speaker === "kanshan"));
    for (const line of drama.lines) {
      assert.ok(line.text.length > 0);
      if (line.sticker) assert.ok(isValidSticker(line.sticker), line.sticker);
      if (line.sound) assert.ok(PET_SOUND_IDS.includes(line.sound));
    }
    assert.equal(pickLivingDrama(period, -1).period, period);
    assert.equal(pickLivingDrama(period, 99).period, period);

    const whisper = pickWindowWhisper(period, "weekend-notebook");
    assert.equal(whisper.period, period);
    assert.equal(whisper.kind, "script");
    assert.equal(whisper.via, "local");
    assert.ok(whisper.text.length > 0);
    if (whisper.sticker) assert.ok(isValidSticker(whisper.sticker));
    assert.deepEqual(pickWindowWhisper(period, "weekend-notebook"), whisper);
  }
});

test("the sound engine is a safe no-op without a browser", () => {
  assert.equal(isSoundMuted(), false);
  assert.equal(playPetSound("meow"), undefined);
  assert.equal(setSoundMuted(true), undefined);
  assert.equal(playPetSound("tea"), undefined);
  setSoundMuted(false);
  assert.equal(typeof unlockPetAudio, "function");
});

test("sound: one gesture unlocks the context, mute persists in fr.sound.v1, and every id synthesizes", async () => {
  const created = [];
  const calls = [];
  class Param {
    constructor(name) {
      this.name = name;
    }
    setValueAtTime(value, time) {
      calls.push(["set", this.name, value, time]);
      return this;
    }
    linearRampToValueAtTime(value, time) {
      calls.push(["linear", this.name, value, time]);
      return this;
    }
    exponentialRampToValueAtTime(value, time) {
      calls.push(["exp", this.name, value, time]);
      return this;
    }
  }
  class Node {
    constructor(kind) {
      this.kind = kind;
      this.gain = new Param(`${kind}.gain`);
      this.frequency = new Param(`${kind}.frequency`);
      created.push(this);
    }
    connect(target) {
      calls.push(["connect", this.kind]);
      return target;
    }
    start(time) {
      calls.push(["start", this.kind, time]);
    }
    stop(time) {
      calls.push(["stop", this.kind, time]);
    }
  }
  class FakeAudioContext {
    constructor() {
      this.currentTime = 3;
      this.state = "running";
      this.sampleRate = 8000;
      this.destination = {};
    }
    createOscillator() {
      return new Node("osc");
    }
    createGain() {
      return new Node("gain");
    }
    createBiquadFilter() {
      return new Node("filter");
    }
    createBufferSource() {
      return new Node("source");
    }
    createBuffer(_channels, frames) {
      return { getChannelData: () => new Float32Array(frames) };
    }
    resume() {
      calls.push(["resume"]);
      this.state = "running";
      return Promise.resolve();
    }
    suspend() {
      calls.push(["suspend"]);
      this.state = "suspended";
      return Promise.resolve();
    }
  }
  const store = new Map();
  globalThis.window = {
    AudioContext: FakeAudioContext,
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    dispatchEvent() {},
  };
  try {
    assert.equal(isSoundMuted(), false);
    const ctx = await unlockPetAudio();
    assert.ok(ctx instanceof FakeAudioContext);

    setSoundMuted(true);
    assert.equal(store.get("fr.sound.v1"), "1");
    assert.equal(isSoundMuted(), true);
    const mutedNodes = created.length;
    for (const id of PET_SOUND_IDS) playPetSound(id);
    assert.equal(created.length, mutedNodes, "muting stops scheduling");

    setSoundMuted(false);
    assert.equal(store.get("fr.sound.v1"), "0");
    for (const id of PET_SOUND_IDS) playPetSound(id);
    assert.ok(created.length > mutedNodes, "unmuted sounds create audio nodes");
    assert.ok(calls.some((call) => call[0] === "start"));

    // An unknown id is ignored, never a crash.
    const before = created.length;
    playPetSound("nope");
    assert.equal(created.length, before);
  } finally {
    delete globalThis.window;
    setSoundMuted(false);
  }
});