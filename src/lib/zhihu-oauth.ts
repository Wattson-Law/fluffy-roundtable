import "server-only";
/**
 * 知乎 OAuth（Authorization Code Flow）与「代表授权用户」的用户数据 API。
 *
 * 硬约束（skills/zhihu/references/oauth.md）：
 *  - app_key、code 交换、OAuth access token 全在服务端；token 只存于 AES-256-GCM 加密的 HttpOnly Cookie，绝不落库、绝不下发 JS。
 *  - 知乎回调实测不返 state：用同浏览器短效 nonce Cookie 做请求关联校验。
 *  - 业务字段 code: 20000 表示成功；优先看 access_token / 用户对象是否存在。
 *  - token 过期或鉴权失败时停止访问，绝不静默退回 Access Secret 本人数据。
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

type Env = Record<string, string | undefined>;
export type Send = (url: string, init?: RequestInit) => Promise<Response>;

export const AUTHORIZE_URL = "https://openapi.zhihu.com/authorize";
export const TOKEN_URL = "https://openapi.zhihu.com/access_token";
export const PROFILE_URL = "https://openapi.zhihu.com/user";
export const USER_API = "https://developer.zhihu.com/api/v1/user";
export const SESSION_COOKIE = "fluffy_zh_oauth";
export const INIT_COOKIE = "fluffy_zh_oauth_init";
export const INIT_COOKIE_PATH = "/api/auth/zhihu";
export const INIT_TTL_SECONDS = 600;
const MAX_SESSION_SECONDS = 7 * 86_400;
const TIMEOUT_MS = 8000;

export interface OAuthConfig {
  appId: string;
  appKey: string;
  redirectUri?: string;
  cookieKey: Buffer;
  accessSecret?: string;
}
export interface ZhihuOAuthUser {
  name: string;
  avatar?: string;
  headline?: string;
  urlToken?: string;
}
export interface OAuthSession {
  accessToken: string;
  expiresAt: number;
  user: ZhihuOAuthUser;
}
export interface LibraryItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  contentType: string;
  likeCount: number;
  author?: string;
}
export interface UserLibrary {
  expired: boolean;
  collections: LibraryItem[];
  contents: LibraryItem[];
}

/** null when the app credentials are not configured; never throws. */
export function oauthConfig(e: Env = process.env): OAuthConfig | null {
  const appId = e.ZHIHU_OAUTH_APP_ID?.trim(), appKey = e.ZHIHU_OAUTH_APP_KEY?.trim();
  if (!appId || !appKey) return null;
  const seed = e.OAUTH_COOKIE_SECRET?.trim() || appKey;
  return {
    appId,
    appKey,
    redirectUri: e.ZHIHU_OAUTH_REDIRECT_URI?.trim() || undefined,
    cookieKey: createHash("sha256").update("fluffy-zh-oauth-cookie\0" + seed).digest(),
    accessSecret: e.ZHIHU_ACCESS_SECRET?.trim() || undefined,
  };
}

/** The public site origin: an explicit hosted origin wins over a (possibly internal) request origin. */
export function siteOrigin(requestUrl: string, e: Env = process.env): string {
  for (const v of [e.RENDER_EXTERNAL_URL, e.REVIEW_ORIGIN]) {
    try { if (v) { const u = new URL(v); if (u.protocol === "https:" || u.hostname === "127.0.0.1") return u.origin; } } catch { /* ignore */ }
  }
  return new URL(requestUrl).origin;
}
export const redirectUriFor = (cfg: OAuthConfig, origin: string) =>
  cfg.redirectUri || `${origin}/api/auth/zhihu/callback`;

export function buildAuthorizeUrl(cfg: Pick<OAuthConfig, "appId">, redirectUri: string, state?: string): string {
  const q = new URLSearchParams({ redirect_uri: redirectUri, app_id: cfg.appId, response_type: "code" });
  if (state) q.set("state", state);
  return `${AUTHORIZE_URL}?${q}`;
}

/** Current live path uses authorization_code; code is accepted for a possible protocol revision. */
export function callbackCode(params: URLSearchParams): string | null {
  const v = params.get("authorization_code") || params.get("code");
  return v && v.length <= 512 ? v : null;
}

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

async function readBody(res: Response): Promise<Record<string, unknown>> {
  try { return asRecord(await res.json()); } catch { return {}; }
}

export async function exchangeAuthorizationCode(
  cfg: Pick<OAuthConfig, "appId" | "appKey">,
  code: string,
  redirectUri: string,
  send: Send = fetch,
): Promise<{ accessToken: string; expiresIn: number }> {
  const body = new URLSearchParams({
    app_id: cfg.appId, app_key: cfg.appKey, grant_type: "authorization_code", redirect_uri: redirectUri, code,
  });
  const res = await send(TOKEN_URL, {
    method: "POST", redirect: "error", cache: "no-store",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: body.toString(), signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const json = await readBody(res), data = asRecord(json.data ?? json.Data);
  // 2026-05-14 实测：成功时业务字段 code 为 20000。只看 access_token 是否存在，不把 20000 当错。
  const accessToken = str(json.access_token) || str(data.access_token);
  if (!res.ok || !accessToken) throw new Error(`zhihu_token_${res.status}`);
  const raw = Number(json.expires_in ?? data.expires_in);
  const expiresIn = Number.isFinite(raw) && raw > 0 ? Math.min(raw, MAX_SESSION_SECONDS) : 3600;
  return { accessToken, expiresIn };
}

function parseProfilePayload(json: Record<string, unknown>): ZhihuOAuthUser | null {
  const envelope = asRecord(json.data ?? json.Data ?? json.user);
  const u = Object.keys(envelope).length ? envelope : json;
  const name = (str(u.name) || str(u.fullname) || str(u.Fullname)).slice(0, 40);
  if (!name) return null;
  const avatar = str(u.avatar) || str(u.avatar_url) || str(u.AvatarUrl);
  const headline = str(u.headline) || str(u.Headline);
  const urlToken = str(u.url_token) || str(u.UrlToken);
  return {
    name,
    ...(/^https:\/\//.test(avatar) ? { avatar: avatar.slice(0, 400) } : {}),
    ...(headline ? { headline: headline.slice(0, 80) } : {}),
    ...(urlToken ? { urlToken: urlToken.slice(0, 80) } : {}),
  };
}

export async function fetchZhihuOAuthProfile(
  accessToken: string,
  send: Send = fetch,
  accessSecret?: string,
): Promise<ZhihuOAuthUser> {
  const fallback: ZhihuOAuthUser = { name: "知乎读者" };
  // 官方 Hackathon Skill (v2026s2) 优先使用 Access Secret + X-OAuth-Token 调用 /user；若未配置或无结果再回落 Bearer OAuth token。
  const headerSets: Record<string, string>[] = [];
  if (accessSecret) {
    headerSets.push({
      Authorization: `Bearer ${accessSecret}`,
      "X-OAuth-Token": accessToken,
      "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
      Accept: "application/json",
    });
  }
  headerSets.push({ Authorization: `Bearer ${accessToken}`, Accept: "application/json" });
  for (const headers of headerSets) {
    try {
      const res = await send(PROFILE_URL, {
        redirect: "error", cache: "no-store", headers, signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) continue;
      const parsed = parseProfilePayload(await readBody(res));
      if (parsed) return parsed;
    } catch { /* try next or return neutral fallback */ }
  }
  return fallback;
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
export function cleanText(html: unknown, cap = 400): string {
  return str(html)
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, k: string) => entities[k])
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .trim()
    .slice(0, cap);
}
function zhihuUrl(v: unknown): string | null {
  try {
    const u = new URL(str(v));
    return u.protocol === "https:" && (u.hostname === "zhihu.com" || u.hostname.endsWith(".zhihu.com")) ? u.href : null;
  } catch { return null; }
}
function libraryItem(raw: unknown): LibraryItem | null {
  const r = asRecord(raw), url = zhihuUrl(r.Url);
  const title = cleanText(r.Title, 120), summary = cleanText(r.Summary, 600);
  if (!url || !(title || summary)) return null;
  const author = cleanText(asRecord(r.Author).Name, 40);
  const like = Number(r.LikeCount);
  return {
    id: "zhlib-" + createHash("sha256").update(url).digest("hex").slice(0, 16),
    title: title || summary.slice(0, 40),
    summary,
    url,
    contentType: /^(answer|article|zvideo|pin|question)$/.test(str(r.ContentType)) ? str(r.ContentType) : "answer",
    likeCount: Number.isFinite(like) && like > 0 ? Math.floor(like) : 0,
    ...(author ? { author } : {}),
  };
}

type ListResult = { expired: true } | { expired: false; items: LibraryItem[] };
async function userList(path: string, accessToken: string, accessSecret: string, send: Send): Promise<ListResult> {
  const res = await send(`${USER_API}/${path}`, {
    redirect: "error", cache: "no-store",
    headers: {
      Authorization: `Bearer ${accessSecret}`,
      "X-OAuth-Token": accessToken,
      "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 401 || res.status === 403) return { expired: true };
  const json = await readBody(res);
  if (Number(json.Code) === 20001) return { expired: true };
  if (!res.ok || Number(json.Code) !== 0) return { expired: false, items: [] };
  const items = asRecord(json.Data).Items;
  return { expired: false, items: Array.isArray(items) ? items.map(libraryItem).filter((v): v is LibraryItem => !!v) : [] };
}

/** Always sends the reader's OAuth token. On any auth failure it stops; it never retries as the Access Secret owner. */
export async function fetchZhihuUserLibrary(accessToken: string, accessSecret: string, send: Send = fetch): Promise<UserLibrary> {
  const none: UserLibrary = { expired: true, collections: [], contents: [] };
  if (!accessToken || !accessSecret) return { ...none, expired: !accessToken };
  const safe = (p: Promise<ListResult>) => p.catch((): ListResult => ({ expired: false, items: [] }));
  const [collections, contents] = await Promise.all([
    safe(userList("collections?Limit=20", accessToken, accessSecret, send)),
    safe(userList("contents?ContentType=all&Limit=10", accessToken, accessSecret, send)),
  ]);
  if (collections.expired || contents.expired) return none;
  return { expired: false, collections: collections.items, contents: contents.items };
}

// ---- AES-256-GCM sealed cookies: base64url(iv[12] | tag[16] | ciphertext) ----
export function seal(value: unknown, key: Buffer): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function unseal<T = unknown>(token: string | undefined | null, key: Buffer): T | null {
  try {
    if (!token || token.length > 8192) return null;
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const d = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function sealSession(s: OAuthSession, key: Buffer) { return seal(s, key); }
export function openSession(token: string | undefined | null, key: Buffer, now = Date.now()): OAuthSession | null {
  const s = unseal<OAuthSession>(token, key);
  if (!s || typeof s.accessToken !== "string" || !s.accessToken || !Number.isFinite(s.expiresAt) || s.expiresAt <= now) return null;
  const name = typeof s.user?.name === "string" && s.user.name ? s.user.name : "知乎读者";
  return { accessToken: s.accessToken, expiresAt: s.expiresAt, user: { ...s.user, name } };
}

/** A short-lived nonce proving the callback lands in the same browser that started the login, plus state match if echoed. */
export function createInitChallenge(key: Buffer, now = Date.now()) {
  const state = randomBytes(16).toString("base64url");
  return { state, cookie: seal({ n: state, exp: now + INIT_TTL_SECONDS * 1000 }, key) };
}
export function newInitNonce(key: Buffer, now = Date.now()) {
  return createInitChallenge(key, now).cookie;
}
export function validInitNonce(token: string | undefined | null, key: Buffer, now = Date.now(), returnedState?: string | null): boolean {
  const v = unseal<{ n?: unknown; exp?: unknown }>(token, key);
  if (!v || typeof v.n !== "string" || v.n.length < 16 || typeof v.exp !== "number" || v.exp <= now) return false;
  if (returnedState) {
    const a = Buffer.from(v.n), b = Buffer.from(returnedState);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  }
  return true;
}

/** Public, token-free view of a session. */
export const publicUser = (s: OAuthSession): ZhihuOAuthUser => ({
  name: s.user.name,
  ...(s.user.avatar ? { avatar: s.user.avatar } : {}),
  ...(s.user.headline ? { headline: s.user.headline } : {}),
});

export const secureRequest = (r: Request) =>
  new URL(r.url).protocol === "https:" || r.headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https";

