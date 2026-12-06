/** GET /api/auth/zhihu/login —— 可选知乎登录入口：写同浏览器 nonce，再跳转知乎授权页。 */
import { NextRequest, NextResponse } from "next/server";
import {
  INIT_COOKIE, INIT_COOKIE_PATH, INIT_TTL_SECONDS, buildAuthorizeUrl, createInitChallenge, oauthConfig, redirectUriFor,
  secureRequest, siteOrigin,
} from "@/lib/zhihu-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export function GET(req: NextRequest) {
  const cfg = oauthConfig();
  if (!cfg) return NextResponse.json({ error: "zhihu_oauth_disabled" }, { status: 503, headers });
  const { state, cookie } = createInitChallenge(cfg.cookieKey);
  const res = NextResponse.redirect(buildAuthorizeUrl(cfg, redirectUriFor(cfg, siteOrigin(req.url)), state), { status: 302, headers });
  res.cookies.set(INIT_COOKIE, cookie, {
    httpOnly: true, sameSite: "lax", path: INIT_COOKIE_PATH, secure: secureRequest(req), maxAge: INIT_TTL_SECONDS,
  });
  return res;
}
