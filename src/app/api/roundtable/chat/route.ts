import "server-only";
import { readJson, reviewAccess, reviewBudget, reviewDeployment, reviewSettings } from "@/lib/review-service";
import { parsePetRequest } from "@/lib/pet-dialogue";
import { planPetTurn } from "@/lib/pet-turn-plan";
import { requestPetReply } from "@/lib/pet-model";

// A single local development process shares the individual test plan. Never queue abandoned turns.
const MAX_IN_FLIGHT = 4;
let inFlight = 0;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
function localRequest(req: Request) {
  const host = req.headers.get("host")?.toLowerCase();
  if (!host || !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host)) return false;
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    return !origin || new URL(origin).host === host;
  } catch {
    return false;
  }
}
function localCredentials() {
  if (process.env.NODE_ENV !== "development") return null;
  const key = process.env.QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY?.trim(),
    model = process.env.PET_CHAT_MODEL?.trim();
  return process.env.PET_CHAT_TEST === "1" && key && model ? { key, model } : null;
}
export function GET(req: Request) {
  const denied = reviewAccess(req); if (denied) return denied;
  const c = reviewDeployment() ? reviewSettings() : localRequest(req) && localCredentials();
  return json(c ? { enabled: true, model: c.model } : { enabled: false });
}
export async function POST(req: Request) {
  const hosted = reviewDeployment();
  const denied = reviewAccess(req); if (denied) return denied;
  if (!hosted && !localRequest(req)) return json({ error: "local_only" }, 403);
  const c = hosted ? reviewSettings() : localCredentials();
  if (!c) return json({ error: "offline" }, 503);
  const input = await readJson(req, 16_384);
  if (!input.ok) return json({ error: "input" }, input.status);
  const p = parsePetRequest(input.value);
  if (!p) return json({ error: "input" }, 400);
  const plan = planPetTurn(p);
  if (p.mode === "handoff" && plan.floor === "reader") return json({ source: "reader_floor" });
  if (!p.reading && plan.fact) return json({ error: "no_reading" }, 422);
  if (inFlight >= MAX_IN_FLIGHT) return json({ error: "busy" }, 429);
  if (hosted && !reviewBudget.chat.take()) return json({error:"review_limit"},429);
  inFlight++;
  try {
    const reply = await requestPetReply(p, c, req.signal);
    if (!reply) return json({ source: "reader_floor" });
    // 向后兼容：reply 永远是第一条（reading_journey / review_smoke 断言 reply.text），
    // replies 同时给出完整接力数组，旧客户端只读 reply 也不破坏。
    const first = {
      speaker: reply.speaker,
      text: reply.text,
      ...(reply.sticker ? { sticker: reply.sticker } : {}),
      ...(reply.emotion ? { emotion: reply.emotion } : {}),
      // 看山的真实知乎荐帖随首条透传；replies 数组里每条各自携带，旧客户端只读 reply 也不破坏。
      ...(reply.recommendations ? { recommendations: reply.recommendations } : {}),
    };
    return json({ source: "model", model: c.model, reply: first, replies: reply.replies ?? [first] });
  } catch (e) {
    const error = (e as Error).message;
    return json(
      { error },
      error === "no_reading"
        ? 422
        : error === "limited"
          ? 429
          : error === "timeout"
            ? 504
            : error === "cancelled"
              ? 499
              : 502,
    );
  } finally {
    inFlight--;
  }
}
