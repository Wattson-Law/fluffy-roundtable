import { reviewHealth } from "@/lib/review-service";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET() {
  const h = reviewHealth();
  return Response.json(h, {status:h.ready ? 200 : 503,headers:{"Cache-Control":"no-store"}});
}
