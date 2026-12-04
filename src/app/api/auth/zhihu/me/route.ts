/** GET /api/auth/zhihu/me[?include=library] —— 只返回昵称等公开资料与收藏摘要，绝不返回 token / secret。 */
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, fetchZhihuUserLibrary, oauthConfig, openSession, publicUser, secureRequest } from "@/lib/zhihu-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET(req: NextRequest) {
  const cfg = oauthConfig();
  if (!cfg) return NextResponse.json({ enabled: false, authenticated: false, hasUserDataApi: false }, { headers });
  const hasUserDataApi = !!cfg.accessSecret;
  const raw = req.cookies.get(SESSION_COOKIE)?.value;
  const session = openSession(raw, cfg.cookieKey);
  const clear = (res: NextResponse) => {
    res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", secure: secureRequest(req), maxAge: 0 });
    return res;
  };
  if (!session) {
    const res = NextResponse.json({ enabled: true, authenticated: false, hasUserDataApi }, { headers });
    return raw ? clear(res) : res;
  }
  const base = { enabled: true, authenticated: true, user: publicUser(session), hasUserDataApi };
  if (req.nextUrl.searchParams.get("include") !== "library" || !cfg.accessSecret)
    return NextResponse.json(base, { headers });
  const lib = await fetchZhihuUserLibrary(session.accessToken, cfg.accessSecret);
  if (lib.expired)
    return clear(NextResponse.json({ enabled: true, authenticated: false, hasUserDataApi, expired: true, collections: [], contents: [] }, { headers }));
  return NextResponse.json({ ...base, expired: false, collections: lib.collections, contents: lib.contents }, { headers });
}
