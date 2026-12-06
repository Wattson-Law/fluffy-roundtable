/** GET /api/auth/zhihu/callback —— 知乎回跳：校验 nonce → 换 token → 拉资料 → 写加密 HttpOnly Cookie。 */
import { NextRequest, NextResponse } from "next/server";
import {
  INIT_COOKIE, INIT_COOKIE_PATH, SESSION_COOKIE, callbackCode, exchangeAuthorizationCode, fetchZhihuOAuthProfile,
  oauthConfig, redirectUriFor, sealSession, secureRequest, siteOrigin, validInitNonce,
} from "@/lib/zhihu-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function GET(req: NextRequest) {
  const origin = siteOrigin(req.url), cfg = oauthConfig(), secure = secureRequest(req);
  const back = (status: "ok" | "error") => {
    const res = NextResponse.redirect(`${origin}/?zhihu_auth=${status}`, { status: 302, headers });
    res.cookies.set(INIT_COOKIE, "", { httpOnly: true, sameSite: "lax", path: INIT_COOKIE_PATH, secure, maxAge: 0 });
    if (status === "error") res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", secure, maxAge: 0 });
    return res;
  };
  if (!cfg) return back("error");
  const code = callbackCode(req.nextUrl.searchParams);
  const returnedState = req.nextUrl.searchParams.get("state");
  if (!code || !validInitNonce(req.cookies.get(INIT_COOKIE)?.value, cfg.cookieKey, Date.now(), returnedState)) return back("error");
  try {
    const { accessToken, expiresIn } = await exchangeAuthorizationCode(cfg, code, redirectUriFor(cfg, origin));
    const user = await fetchZhihuOAuthProfile(accessToken, fetch, cfg.accessSecret);
    const res = back("ok");
    res.cookies.set(SESSION_COOKIE, sealSession({ accessToken, expiresAt: Date.now() + expiresIn * 1000, user }, cfg.cookieKey), {
      httpOnly: true, sameSite: "lax", path: "/", secure, maxAge: expiresIn,
    });
    return res;
  } catch {
    return back("error");
  }
}
