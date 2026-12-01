/** Server-side policy for a single, invite-only review instance. No reader identifiers or transcripts. */
import { createHash, timingSafeEqual } from "node:crypto";
type Env = Record<string, string | undefined>;
export type ReviewProvider = "deepseek" | "bailian" | "token-plan";
export const reviewDeployment = (e: Env = process.env) =>
  e.NODE_ENV === "production" && (e.RENDER === "true" || e.FLUFFY_REVIEW_SERVICE === "1");

function origin(e: Env) {
  try {
    const u = new URL(e.RENDER_EXTERNAL_URL || e.REVIEW_ORIGIN || "");
    const localQA = e.RENDER !== "true" && u.protocol === "http:" && u.hostname === "127.0.0.1";
    return (u.protocol === "https:" || localQA) && !u.username && !u.password &&
      !u.search && !u.hash && u.pathname === "/" ? u : null;
  } catch { return null; }
}
const validInvite = (e: Env) => /^[\x21-\x7e]{24,160}$/.test(e.REVIEW_INVITE || "");
// Staging only: never promote a rehearsal or its local replies to a live model service.
function loopbackPreview(e: Env) {
  const site = origin(e);
  return reviewDeployment(e) && e.FLUFFY_REVIEW_SERVICE === "1" && e.REVIEW_PREVIEW_ONLY === "1" &&
    e.RENDER !== "true" && site?.protocol === "http:" && site.hostname === "127.0.0.1" && validInvite(e);
}
export function reviewSettings(e: Env = process.env) {
  const provider = e.REVIEW_PROVIDER, key = e.REVIEW_MODEL_API_KEY?.trim(), model = e.REVIEW_MODEL_ID?.trim();
  const validProvider = provider === "deepseek" || provider === "bailian" || provider === "token-plan";
  if (e.REVIEW_PREVIEW_ONLY === "1" || !reviewDeployment(e) || e.FLUFFY_REVIEW_SERVICE !== "1" || !origin(e) ||
      !validInvite(e) ||
      !validProvider || !key || (provider !== "token-plan" && /^sk-sp-/i.test(key)) ||
      key === e.QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY?.trim() || !model || !/^[\w.:-]{1,100}$/.test(model)) return null;
  return { provider: provider as ReviewProvider, model, key };
}
export function reviewHealth(e: Env = process.env) {
  const revision = e.RENDER_GIT_COMMIT || e.REVIEW_REVISION || "";
  const artifact = /^[0-9a-f]{64}$/.test(e.REVIEW_ARTIFACT || "") ? e.REVIEW_ARTIFACT : null;
  return { service: "fluffy-reading", artifact, ready: !!reviewSettings(e), preview: loopbackPreview(e), revision: /^[0-9a-f]{40}$/.test(revision) ? revision : null };
}
const deny = (code: string, status: number, more: Record<string,string> = {}) =>
  Response.json({error:code}, {status,headers:{"Cache-Control":"private, no-store",...more}});
const digest = (value: string) => createHash("sha256").update(value).digest();
export function reviewAccess(r: Request, e: Env = process.env): Response | null {
  if (!reviewDeployment(e)) return null;
  if (!reviewSettings(e) && !loopbackPreview(e)) return deny("offline",503);
  const site = origin(e)!;
  if (r.headers.get("host")?.toLowerCase() !== site.host) return deny("wrong_site",403);
  const expected = "Basic " + Buffer.from("judge:" + e.REVIEW_INVITE).toString("base64");
  if (!timingSafeEqual(digest(r.headers.get("authorization") || ""), digest(expected)))
    return deny("invite_required",401,{"WWW-Authenticate":'Basic realm="Fluffy reading room", charset="UTF-8"'});
  const api = new URL(r.url).pathname.startsWith("/api/");
  if ((api && r.headers.get("sec-fetch-site") === "cross-site") ||
      (!["GET","HEAD"].includes(r.method) && r.headers.get("origin") !== site.origin)) return deny("wrong_site",403);
  return null;
}
export const liveReviewFeed = (e: Env = process.env) => e.REVIEW_PREVIEW_ONLY !== "1" && e.NEXT_PUBLIC_REVIEW_FEED === "live" && !!e.ZHIHU_ACCESS_SECRET?.trim();

// Fixed UTC day + sliding minute, counted before sending, even if the upstream fails. No user tracking.
export function budget(perMinute: number, perDay: number) {
  let recent: number[] = [], day = -1, spent = 0;
  return { take(units = 1, now = Date.now()) {
    if (!Number.isInteger(units) || units < 1 || units > perMinute) return false;
    const today = Math.floor(now / 86_400_000);
    if (today !== day) { day = today; spent = 0; }
    recent = recent.filter(t => now - t < 60_000);
    if (recent.length + units > perMinute || spent + units > perDay) return false;
    spent += units; for (let i=0; i<units; i++) recent.push(now);
    return true;
  }};
}
type Budgets = { chat: ReturnType<typeof budget>; catalog: ReturnType<typeof budget> };
const state = globalThis as typeof globalThis & { __fluffyReviewBudget?: Budgets };
export const reviewBudget = state.__fluffyReviewBudget ??= { chat: budget(8, 80), catalog: budget(16, 160) };

/** Limit bytes while reading, including requests with no Content-Length. */
export async function readJson(r: Request, limit: number): Promise<{ok:true;value:unknown}|{ok:false;status:number}> {
  if (r.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return {ok:false,status:415};
  if (Number(r.headers.get("content-length")) > limit) return {ok:false,status:413};
  const stream = r.body?.getReader(); if (!stream) return {ok:false,status:400};
  try {
    const chunks: Uint8Array[]=[]; let length=0;
    while (true) { const {done,value}=await stream.read(); if (done) break;
      length+=value.byteLength; if (length>limit) { void stream.cancel().catch(()=>{}); return {ok:false,status:413}; }
      chunks.push(value);
    }
    return {ok:true,value:JSON.parse(Buffer.concat(chunks,length).toString("utf8"))};
  } catch { return {ok:false,status:400}; } finally { stream.releaseLock(); }
}
