/**
 * AbortSignal.any / AbortSignal.timeout are missing in older iOS Safari and several in-app browsers
 * (calling them throws and blanks the room). These fall back to a plain AbortController.
 */
type Native = { any?: (signals: AbortSignal[]) => AbortSignal; timeout?: (ms: number) => AbortSignal };

export function anySignal(signals: AbortSignal[], native: boolean = true): AbortSignal {
  const fn = (AbortSignal as unknown as Native).any;
  if (native && typeof fn === "function") return fn.call(AbortSignal, signals);
  const c = new AbortController();
  const done = signals.find((s) => s.aborted);
  if (done) {
    c.abort(done.reason);
    return c.signal;
  }
  const stop = () => signals.forEach((s) => s.removeEventListener("abort", onAbort));
  function onAbort(this: AbortSignal) {
    stop();
    c.abort(this.reason);
  }
  for (const s of signals) s.addEventListener("abort", onAbort, { once: true });
  return c.signal;
}

export function timeoutSignal(ms: number, native: boolean = true): AbortSignal {
  const fn = (AbortSignal as unknown as Native).timeout;
  if (native && typeof fn === "function") return fn.call(AbortSignal, ms);
  const c = new AbortController();
  setTimeout(() => {
    let reason: unknown;
    try { reason = new DOMException("signal timed out", "TimeoutError"); } catch { reason = new Error("TimeoutError"); }
    c.abort(reason);
  }, ms);
  return c.signal;
}
