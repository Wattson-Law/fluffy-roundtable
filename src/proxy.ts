import { NextResponse, type NextRequest } from "next/server";
import { reviewAccess, reviewDeployment, liveReviewFeed, zhihuAuthRoutes } from "@/lib/review-service";

// The product, model and reading routes share one origin. Keep health public for the hosting probe.
export function proxy(req: NextRequest) {
  if (!reviewDeployment() || req.nextUrl.pathname === "/api/health") return NextResponse.next();
  const denied = reviewAccess(req); if (denied) return denied;
  const p = req.nextUrl.pathname;
  if (p.startsWith("/api/")) {
    const headers = { "Cache-Control": "private, no-store" };
    if (p === "/api/zhihu/quota") return NextResponse.json({ live: false, items: [] }, { headers });
    const allowed = p === "/api/roundtable/chat" || p === "/api/roundtable/follow-up" || zhihuAuthRoutes.includes(p) ||
      (liveReviewFeed() && ["/api/zhihu/hot", "/api/zhihu/search", "/api/roundtable/analyze"].includes(p));
    if (!allowed) return NextResponse.json({error:"disabled"},{status:404,headers});
  }
  const response = NextResponse.next(); response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer"); response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
export const config = { matcher: ["/((?!_next/static/|_next/image/).*)"] };
