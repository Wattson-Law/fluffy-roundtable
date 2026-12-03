import { useEffect, useRef, useState } from "react";
import type { Room } from "@/lib/companion";

const cadence = [0, 1400, 1800, 1600];
/** CabinModal is keyed by room. A restored transcript is history, not a new show. */
export function useOpeningPlayback(room: Room | undefined, advance: ((key: string, cursor: number) => void) | undefined,
  ready: boolean, reduced: boolean, draft: string) {
  const [state, setState] = useState<"playing" | "paused" | "cancelled">(() => room?.turns.length ? "cancelled" : "playing");
  const timer = useRef(0);
  const key = room?.key, cursor = room?.cursor ?? 0;
  const eligible = !!(advance && room?.context.length && !room.conversation && state !== "cancelled");
  const next = eligible ? (cursor === 0 ? "purr_cat" : room?.result?.dialogues[cursor]?.speaker) : undefined;
  const pending = eligible && (cursor === 0 || !!next);
  const typing = !!draft.trim();
  function stop(cancel: boolean) {
    window.clearTimeout(timer.current);
    setState(old => cancel || old === "cancelled" ? "cancelled" : "paused");
  }
  useEffect(() => {
    if (pending && ready && key && advance && !typing && state === "playing") {
      if (!cursor) advance(key, cursor);
      else timer.current = window.setTimeout(() => advance(key, cursor), reduced ? 350 : cadence[cursor]);
    }
    return () => window.clearTimeout(timer.current);
  }, [advance, cursor, key, pending, ready, reduced, state, typing]);
  return { next: !typing && ready && pending ? next : undefined, paused: state === "paused",
    pause: () => stop(false), cancel: () => stop(true), resume: () => setState("playing") };
}
