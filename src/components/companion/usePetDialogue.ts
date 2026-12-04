"use client";
import { useEffect, useRef, useState } from "react";
import { getDayPeriod, pickLivingDrama } from "@/lib/living-room-scripts";
import { type Sticker, pickFallbackSticker } from "@/lib/sticker-pack";
import { resolveVibe } from "@/lib/pet-rhythm";
import {
  appendRelayReply,
  changeRoom,
  type Turn,
  settleSpeech,
  startSpeech,
  type Room,
  type SpeechStart,
} from "@/lib/companion";
import { canHandoff, isPet, packetForRoom, type PetPacket } from "@/lib/pet-dialogue";
import { readingForRoom, sameReading, type TableReading } from "@/lib/table-reading";
import { memoryRequest } from "@/lib/shared-memory";
import { leavesReading } from "@/lib/turn-intent";
import { getBook, updateBook } from "@/lib/storage";

import { publicExhibit } from "@/lib/public-exhibit";
import { anySignal, timeoutSignal } from "@/lib/abort-any";

const endpoint = "/api/roundtable/chat";
const reasons: Record<string, string> = {
  busy: "同时开口的伙伴太多，这句没有排队，可以稍后再问",
  limited: "模型限流或额度不足",
  access: "模型未授权",
  timeout: "模型回应超时",
  invalid_reply: "模型回复没有符合这一轮的人设格式",
  off_intent: "这句没有照你刚才想要的方式接话",
  ungrounded: "这句没能对回桌上的原文",
  no_reading: "这桌还没有共享原句",
  offline: "在线伙伴暂未开放",
  invite_required: "展台口令已失效，请刷新页面重新进入",
  review_limit: "展台本轮的在线对话名额已用完，请稍后再试",
};
/** Only Home owns this hook. The portable trial never imports a transport or queries status. */
export function usePetDialogue() {
  const [model, setModel] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const grant = useRef<{ key: string; reading: TableReading } | null>(null);
  const ids = useRef(new Set<string>());
  const [yieldedAt, setYieldedAt] = useState<string | null>(null);
  const epoch = useRef<number | undefined>(undefined);
  function remember(id: string) {
    ids.current.add(id);
    // Only the last seven are usable in a packet. Keep a small cushion for local turns.
    if (ids.current.size > 16) ids.current.delete(ids.current.values().next().value!);
  }
  const [checking, setChecking] = useState(true);
  const active = useRef<AbortController | null>(null),
    since = useRef(0);
  // 接力后续气泡的错峰定时器：卸载／关闭小屋／换话题时必须清理，绝不把上一轮的话冒到新对话里。
  const relayTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  function clearRelay() {
    for (const t of relayTimers.current) clearTimeout(t);
    relayTimers.current = [];
  }
  function scheduleRelay(
    key: string,
    relay: NonNullable<SpeechStart["relay"]>,
    via: "model" | "local" | "fallback",
  ) {
    clearRelay();
    let delay = 0;
    relay.slice(1).forEach((r, i) => {
      delay += 500 + i * 120; // 每拍间隔 500／620ms，落在 450–750ms 错峰区间
      relayTimers.current.push(
        setTimeout(() => {
          updateBook((b) => appendRelayReply(b, key, r, Date.now(), via));
          const tail = getBook()
            .threads.find((t) => t.key === key)
            ?.turns.at(-1);
          if (tail && tail.speaker !== "user" && tail.via === via) remember(tail.id);
        }, delay),
      );
    });
  }
  useEffect(() => {
    since.current = Date.now();
    if (publicExhibit) {
      setChecking(false);
      return () => clearRelay();
    }
    const c = new AbortController();
    void fetch(endpoint, {
      signal: anySignal([c.signal, timeoutSignal(6000)]),
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((j) => {
        if (!c.signal.aborted && j.enabled && typeof j.model === "string") setModel(j.model);
      })
      .catch(() => {})
      .finally(() => {
        if (!c.signal.aborted) setChecking(false);
      });
    return () => {
      c.abort();
      active.current?.abort();
      clearRelay();
    };
  }, []);
  function cancel() {
    active.current?.abort();
    active.current = null;
    clearRelay();
    setBusy(false);
    setNotice("");
  }
  function resetDialogue() {
    epoch.current = getBook().memoryEpoch;
    cancel();
    ids.current = new Set();
    setYieldedAt(null);
  }
  function enterRoom(room?: Room) {
    resetDialogue();
    const reading = readingForRoom(room);
    grant.current = room && reading ? { key: room.key, reading } : null;
  }
  function sharedFor(room?: Room) {
    const g = grant.current;
    return g && room?.key === g.key && sameReading(g.reading, readingForRoom(room))
      ? g.reading
      : null;
  }
  async function deliver(
    room: Room,
    mode: PetPacket["mode"],
    anchor: string,
    fallback?: SpeechStart["fallback"],
  ) {
    const sentEpoch = getBook().memoryEpoch;
    const p = packetForRoom(room, since.current, mode, {
      ids: ids.current,
      reading: sharedFor(room),
    });
    const deadline = timeoutSignal(26000);
    const c = new AbortController();
    active.current = c;
    setBusy(true);
    setNotice("");
    try {
      if (!p) throw Error("input");
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: anySignal([c.signal, deadline]),
        body: JSON.stringify(p),
      });
      const j = await res.json();
      if (getBook().memoryEpoch !== sentEpoch) return;
      if (res.ok && j.source === "reader_floor" && mode === "handoff") {
        // This is a successful handoff back to the human, not a failed (or synthetic) pet reply.
        if (
          !c.signal.aborted &&
          getBook()
            .threads.find((t) => t.key === room.key)
            ?.turns.at(-1)?.id === anchor
        )
          setYieldedAt(anchor);
        return;
      }
      if (
        !res.ok ||
        j.source !== "model" ||
        !isPet(j.reply?.speaker) ||
        typeof j.reply?.text !== "string" ||
        !j.reply.text.trim()
      )
        throw Error(typeof j.error === "string" ? j.error : "invalid_reply");
      if (!c.signal.aborted) {
        // j.reply / j.replies 原封不动透传（含看山的 recommendations 真实荐帖），
        // settleSpeech / appendRelayReply 会把它写进对应 Turn，供 RoundThread 渲染卡片。
        const updated = updateBook((b) =>
          settleSpeech(b, room.key, anchor, j.reply, Date.now(), "model"),
        );
        const tail = updated.threads.find((t) => t.key === room.key)?.turns;
        if (tail?.at(-2)?.id === anchor && tail.at(-1)?.via === "model") remember(tail.at(-1)!.id);
        // 单请求多宠接力：第 1 条已落位，第 2、3 条错峰冒泡，activeSpeaker 随之切换。
        if (Array.isArray(j.replies) && j.replies.length > 1)
          scheduleRelay(room.key, j.replies, "model");
      }
    } catch (e) {
      if (
        !c.signal.aborted &&
        getBook().memoryEpoch === sentEpoch &&
        getBook()
          .threads.find((t) => t.key === room.key)
          ?.turns.at(-1)?.id === anchor
      ) {
        const msg =
          reasons[deadline.aborted ? "timeout" : (e as Error).message] ?? "模型这次没连上";
        if (fallback) {
          updateBook((b) => settleSpeech(b, room.key, anchor, fallback, Date.now(), "fallback"));
          if (fallback.replies && fallback.replies.length > 1)
            scheduleRelay(room.key, fallback.replies, "fallback");
        }
        setNotice(msg + (fallback ? "，这句由本机接住。" : "，没有生成第二句。"));
      }
    } finally {
      if (active.current === c) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  function send(key: string, text: string) {
    if (leavesReading(text)) enterRoom(); // Also honor an explicit spoken withdrawal.
    else if (memoryRequest(text) || epoch.current !== getBook().memoryEpoch) resetDialogue();
    else cancel();
    let speech!: SpeechStart;
    const b = updateBook((b) => {
      speech = startSpeech(
        b,
        key,
        text,
        Date.now(),
        !!model,
        sharedFor(b.threads.find((t) => t.key === key)),
      );
      return speech.book;
    });
    const room = b.threads.find((t) => t.key === key);
    if (b.memoryEpoch !== epoch.current) resetDialogue();
    if (room && speech.anchor) {
      remember(speech.anchor);
      void deliver(room, "reader", speech.anchor, speech.fallback);
    } else if (room && speech.relay) {
      // 离线公开版：第 1 条已由 startSpeech 落位，其余错峰冒泡进聊天流。
      scheduleRelay(key, speech.relay, "local");
    }
  }
  function sendSticker(key: string, sticker: Sticker) {
    cancel();
    const now = Date.now();
    updateBook((b) =>
      changeRoom(b, key, (room) => {
        const pet = (
          { nuonuo: "purr_cat", yaoyao: "shiba", yuangu: "owl", kanshan: "kanshan" } as const
        )[sticker.speaker];
        const vibe = resolveVibe("", room.conversation?.need ?? "");
        const drama = pickLivingDrama(getDayPeriod(), room.turns.length);
        const line = drama.lines.find((t) => t.speaker === pet);
        const id = `${key}:${now}:sticker`;
        const additions: Turn[] = [
          {
            id,
            speaker: "user",
            at: now,
            text: sticker.label,
            sticker: sticker.id,
            kind: "script",
            via: "local",
          },
          {
            id: id + ":pet",
            speaker: pet,
            at: now + 1,
            kind: "script",
            via: "local",
            text:
              vibe === "cozy"
                ? "收到啦。你不用再说什么，我就在旁边。"
                : (line?.text ?? "收到你的贴纸啦。"),
            sticker:
              vibe === "cozy"
                ? pickFallbackSticker(pet, "listen").id
                : (line?.sticker ?? pickFallbackSticker(pet, "cheer").id),
          },
        ];
        return { ...room, touched: now, turns: [...room.turns, ...additions].slice(-72) };
      }),
    );
  }
  function floorFor(room?: Room): "none" | "offer" | "reader" {
    const last = room?.turns.at(-1);
    if (
      !model ||
      !room ||
      !last ||
      last.kind !== "reply" ||
      last.via !== "model" ||
      !ids.current.has(last.id)
    )
      return "none";
    if (getBook().memoryEpoch !== epoch.current) return "none";
    if (yieldedAt === last.id) return "reader";
    return canHandoff(room, since.current, { ids: ids.current, reading: sharedFor(room) })
      ? "offer"
      : "reader";
  }
  function pass(key: string) {
    const room = getBook().threads.find((t) => t.key === key);
    if (!active.current && room && floorFor(room) === "offer")
      void deliver(room, "handoff", room.turns.at(-1)!.id);
  }
  return {
    model,
    checking,
    busy,
    notice,
    cancel,
    resetDialogue,
    enterRoom,
    send,
    sendSticker,
    floorFor,
    pass,
  };
}
