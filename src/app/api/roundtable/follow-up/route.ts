/**
 * POST /api/roundtable/follow-up —— 决策追问后的刘看山定制拍板（§3.3 轻交互芯片）
 * 纯规则生成，不额外烧 LLM 与知乎额度。
 */
import { NextRequest, NextResponse } from "next/server";
import { readJson } from "@/lib/review-service";
import type { DialogueLine } from "@/types";

export const runtime = "nodejs";

interface Body {
  choiceId?: string;
  choiceLabel?: string;
  topicTitle?: string;
}

export async function POST(req: NextRequest) {
  const input = await readJson(req, 16_384);
  if (!input.ok) return NextResponse.json({error:"input"},{status:input.status});
  const {
    choiceId = "",
    choiceLabel = "",
    topicTitle = "",
  } = (input.value ?? {}) as Body;

  if (
    typeof choiceId !== "string" ||
    typeof choiceLabel !== "string" ||
    typeof topicTitle !== "string"
  )
    return NextResponse.json({ message: "请选择本轮卡片上的方向。" }, { status: 400 });
  const longTerm = choiceId === "long_term" || /三年|复利|长期/.test(choiceLabel);
  const shortTerm = choiceId === "short_term" || /现金流|确定性|一年|短期/.test(choiceLabel);

  if (!shortTerm && !longTerm) {
    const preference = String(choiceLabel).trim().slice(0, 45);
    if (!preference) return NextResponse.json({ message: "请先选一个方向。" }, { status: 400 });
    return NextResponse.json({
      dialogue: {
        speaker: "kanshan",
        mood: "calm",
        text: `我把你选的「${preference}」放在卡片上。它是你这次在意的条件，不是非这样不可。`,
      },
      microAction: `用三分钟，写下一件能帮你核对「${preference}」的小事。`,
      topicTitle,
    });
  }

  const line: DialogueLine = {
    speaker: "kanshan",
    mood: "calm",
    text: shortTerm
      ? `既然你更看重眼下的确定性，那判断标准就清楚了：优先选能在半年内看到回报、失败成本低的那条路，别被"三年后会怎样"的宏大叙事牵着走。先稳住现金流，复利可以之后再补。`
      : `既然你愿意为三年后的复利让渡一点眼前收益，那就别太在意起步的薪资落差，重点看这条路能不能持续积累可迁移的东西。只提醒一句：给自己定一个止损期限，别无限期耗着。`,
  };

  const microAction = shortTerm
    ? "今晚列出 3 个半年内能验证的小目标，挑最容易启动的那个，明天就动。"
    : "今晚写下你希望三年后掌握的那项核心能力，再倒推这个月能开始积累的第一步。";

  return NextResponse.json({
    dialogue: line,
    microAction,
    topicTitle,
  });
}
