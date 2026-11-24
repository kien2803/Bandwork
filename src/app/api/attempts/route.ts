import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logErrorsFromAttempt } from "@/lib/errors";
import { KIND_MODULE } from "@/lib/practice";

const KINDS = new Set(Object.keys(KIND_MODULE));
const MODULES = new Set(Object.values(KIND_MODULE));

export async function POST(req: Request) {
  let body: {
    module?: string;
    kind?: string;
    refId?: number;
    score?: number | null;
    detail?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const { module, kind, refId, score, detail } = body;
  if (
    typeof module !== "string" ||
    !MODULES.has(module as never) ||
    typeof kind !== "string" ||
    !KINDS.has(kind as never) ||
    typeof refId !== "number" ||
    !Number.isInteger(refId) ||
    refId < 1 ||
    (score != null &&
      (typeof score !== "number" ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 100))
  ) {
    return NextResponse.json(
      { error: "module, kind, refId and a 0–100 score are required" },
      { status: 400 },
    );
  }

  const attempt = await db.attempt.create({
    data: {
      module,
      kind,
      refId,
      score: score ?? null,
      detail: detail === undefined ? null : JSON.stringify(detail).slice(0, 4000),
    },
  });

  try {
    await logErrorsFromAttempt(
      attempt,
      detail && typeof detail === "object"
        ? (detail as Record<string, unknown>)
        : null,
    );
  } catch {
    // The notebook is derived data — never fail the attempt over it.
  }

  return NextResponse.json(attempt, { status: 201 });
}
