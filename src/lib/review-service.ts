/** Server-side policy for a single public review instance. No reader identifiers or transcripts. */
import { createHash, timingSafeEqual } from "node:crypto";
type Env = Record<string, string | undefined>;
export type ReviewProvider = "deepseek" | "bailian" | "token-plan" | "fortytwo";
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
  const validProvider = provider === "deepseek" || provider === "bailian" || provider === "token-plan" || provider === "fortytwo";
  if (e.REVIEW_PREVIEW_ONLY === "1" || !reviewDeployment(e) || e.FLUFFY_REVIEW_SERVICE !== "1" || !origin(e) ||
      !validInvite(e) ||
      !validProvider || !key || (provider !== "token-plan" && /^sk-sp-/i.test(key)) ||
      key === e.QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY?.trim() || !model ||
      model.length > 100 || model.includes("..") || !/^[\w.:-]+(?:\/[\w.:-]+)?$/.test(model)) return null;
  return { provider: provider as ReviewProvider, model, key };
}
export function reviewHealth(e: Env = process.env) {
  const revision = e.RENDER_GIT_COMMIT || e.REVIEW_REVISION || "";
  const artifact = /^[0-9a-f]{64}$/.test(e.REVIEW_ARTIFACT || "") ? e.REVIEW_ARTIFACT : null;
  return { service: "fluffy-reading", artifact, ready: !!reviewSettings(e), preview: loopbackPreview(e), revision: /^[0-9a-f]{40}$/.test(revision) ? revision : null };
}
const deny = (code: string, status: number, more: Record<string,string> = {}) =>
  Response.json({error:code}, {status,headers:{"Cache-Control":"private, no-store",...more}});
// Optional reader sign-in. Tokens stay in an encrypted HttpOnly cookie; the judge invitation still applies.
export const zhihuAuthRoutes = ["/api/auth/zhihu/login", "/api/auth/zhihu/callback", "/api/auth/zhihu/me", "/api/auth/zhihu/logout"];
export const PUBLIC_EXHIBIT_URL = "https://wattson-law.github.io/fluffy-roundtable/";
// Shown when an in-app browser (WeChat, Feishu, Zhihu) swallows the Basic-auth prompt. No secret or invite inside.
const INVITE_PAGE = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>毛茸茸圆桌 · 评审入口</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6efe3;color:#4a3b2c;font:15px/1.75 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}main{max-width:420px;margin:24px 16px;padding:26px 22px;background:#fffaf2;border:1px solid #e6d6bf;border-radius:18px;box-shadow:0 10px 30px #8a6a4018}h1{font-size:20px;margin:0 0 6px}ol{padding-left:20px;margin:10px 0}b{color:#8a5a2b}a{color:#a0522d}.alt{margin-top:16px;padding-top:12px;border-top:1px dashed #e0cdb2;font-size:14px}</style></head><body><main><h1>糯糯在门口等你 🐾</h1><p>这里是评委专用的在线小屋，需要先输入展台口令。</p><ol><li>如果没有弹出登录框（微信、飞书、知乎内置浏览器常会这样），请点右上角 <b>···</b>，选择「<b>在系统浏览器中打开</b>」。</li><li>用户名填 <b>judge</b>，密码填评审邀请里的口令。</li></ol><p class="alt">没有口令也没关系：<a href="${PUBLIC_EXHIBIT_URL}" rel="noreferrer">打开公开免密体验站 →</a><br>四位伙伴同样在那里陪你读热榜。</p></main></body></html>`;
const digest = (value: string) => createHash("sha256").update(value).digest();
/** The judge invitation still works, but it is now an optional fast lane rather than the front door. */
export function hasValidInvite(r: Request, e: Env = process.env): boolean {
  if (!validInvite(e)) return false;
  const expected = "Basic " + Buffer.from("judge:" + e.REVIEW_INVITE).toString("base64");
  return timingSafeEqual(digest(r.headers.get("authorization") || ""), digest(expected));
}
export function reviewAccess(r: Request, e: Env = process.env): Response | null {
  if (!reviewDeployment(e)) return null;
  if (!reviewSettings(e) && !loopbackPreview(e)) return deny("offline",503);
  const site = origin(e)!;
  if (r.headers.get("host")?.toLowerCase() !== site.host) return deny("wrong_site",403);
  const pathname = new URL(r.url).pathname, api = pathname.startsWith("/api/");
  // Public by default: anyone with the link may walk in. Operators may still close the door with REVIEW_REQUIRE_INVITE=1.
  if (e.REVIEW_REQUIRE_INVITE === "1" && !hasValidInvite(r, e)) {
    const challenge = {"WWW-Authenticate":'Basic realm="Fluffy reading room", charset="UTF-8"'};
    if (!api && (r.headers.get("accept") || "").includes("text/html"))
      return new Response(INVITE_PAGE, {status:401,headers:{"Cache-Control":"private, no-store","Content-Type":"text/html; charset=utf-8",...challenge}});
    return deny("invite_required",401,challenge);
  }
  // Zhihu's authorization page 302s back as a top-level cross-site GET; every other API stays same-site only.
  const zhihuReturn = r.method === "GET" && pathname === "/api/auth/zhihu/callback";
  if ((api && !zhihuReturn && r.headers.get("sec-fetch-site") === "cross-site") ||
      (!["GET","HEAD"].includes(r.method) && r.headers.get("origin") !== site.origin)) return deny("wrong_site",403);
  return null;
}
export const liveReviewFeed = (e: Env = process.env) => e.REVIEW_PREVIEW_ONLY !== "1" && e.NEXT_PUBLIC_REVIEW_FEED === "live" && !!e.ZHIHU_ACCESS_SECRET?.trim();

// Fixed UTC day + sliding minute, counted before sending, even if the upstream fails. No user tracking.
export function budget(perMinute: number, perDay: number) {
  let recent: number[] = [], day = -1, spent = 0;
  const room = (units: number, now: number) => {
    if (!Number.isInteger(units) || units < 1 || units > perMinute) return false;
    const used = Math.floor(now / 86_400_000) === day ? spent : 0;
    return recent.filter(t => now - t < 60_000).length + units <= perMinute && used + units <= perDay;
  };
  return {
    // A look-ahead lets a caller reserve two pools without charging the first one for a turn it never sends.
    peek(units = 1, now = Date.now()) { return room(units, now); },
    take(units = 1, now = Date.now()) {
      if (!room(units, now)) return false;
      const today = Math.floor(now / 86_400_000);
      if (today !== day) { day = today; spent = 0; }
      recent = recent.filter(t => now - t < 60_000);
      spent += units; for (let i=0; i<units; i++) recent.push(now);
      return true;
    },
  };
}
/** One fair key per network address, as far as the edge can tell us. Never a reader identity. */
export function clientIp(r: Request): string {
  const seen = [r.headers.get("cf-connecting-ip"), r.headers.get("x-forwarded-for")?.split(",")[0], r.headers.get("x-real-ip")]
    .map(v => v?.trim()).find(Boolean)?.slice(0, 64).trim();
  return seen || "anonymous";
}
/** Independent allowance per address, bounded so an unbounded stream of addresses cannot grow the table. */
export function ipBudget(perMinute: number, perDay: number, maxKeys = 5000) {
  const per = new Map<string, ReturnType<typeof budget>>();
  const bucket = (ip: string) => {
    const seen = per.get(ip);
    // Map keeps insertion order and every use re-inserts, so the first key is the least recently used one.
    if (seen) { per.delete(ip); per.set(ip, seen); return seen; }
    while (per.size >= maxKeys) { const oldest = per.keys().next().value; if (oldest === undefined) break; per.delete(oldest); }
    const fresh = budget(perMinute, perDay); per.set(ip, fresh); return fresh;
  };
  return {
    peek(ip: string, units = 1, now = Date.now()) {
      return per.get(ip)?.peek(units, now) ?? (Number.isInteger(units) && units >= 1 && units <= perMinute && units <= perDay);
    },
    take(ip: string, units = 1, now = Date.now()) { return bucket(ip).take(units, now); },
    size() { return per.size; },
  };
}
type Budgets = {
  chat: ReturnType<typeof budget>;
  chatPerIp: ReturnType<typeof ipBudget>;
  chatVip: ReturnType<typeof budget>;
  catalog: ReturnType<typeof budget>;
};
const state = globalThis as typeof globalThis & { __fluffyReviewBudget?: Budgets };
export const reviewBudget = state.__fluffyReviewBudget ??= {
  chat: budget(60, 3000), chatPerIp: ipBudget(12, 80), chatVip: budget(30, 500), catalog: budget(60, 1200),
};
/**
 * Reserve one hosted chat turn. A judge with the invitation draws on a reserve pool, so the shared pool
 * running dry never shows a judge the offline engine; an anonymous visitor can never drain that pool alone.
 */
export function takeChatQuota(r: Request, e: Env = process.env, now = Date.now()): boolean {
  if (hasValidInvite(r, e)) return reviewBudget.chat.take(1, now) || reviewBudget.chatVip.take(1, now);
  const ip = clientIp(r);
  if (!reviewBudget.chat.peek(1, now) || !reviewBudget.chatPerIp.peek(ip, 1, now)) return false;
  reviewBudget.chat.take(1, now); reviewBudget.chatPerIp.take(ip, 1, now);
  return true;
}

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
