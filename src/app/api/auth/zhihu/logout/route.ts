/** POST /api/auth/zhihu/logout —— 清除两枚 OAuth Cookie。服务端本来就不落库，无需撤销记录。 */
import { NextRequest, NextResponse } from "next/server";
import { INIT_COOKIE, INIT_COOKIE_PATH, SESSION_COOKIE, secureRequest } from "@/lib/zhihu-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  const secure = secureRequest(req);
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", secure, maxAge: 0 });
  res.cookies.set(INIT_COOKIE, "", { httpOnly: true, sameSite: "lax", path: INIT_COOKIE_PATH, secure, maxAge: 0 });
  return res;
}
