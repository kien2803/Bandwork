import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// POST /api/vocab/review — record one flashcard rating.
// Body: { wordId: number, result: 1 | 2 | 3 }
//   1 = Again (didn't remember) · 2 = Getting there · 3 = Know it
export async function POST(req: Request) {
  let body: { wordId?: unknown; result?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  if (
    !Number.isInteger(body.wordId) ||
    (body.wordId as number) < 1 ||
    typeof body.result !== "number" ||
    ![1, 2, 3].includes(body.result)
  ) {
    return NextResponse.json(
      { error: "wordId and result (1|2|3) are required" },
      { status: 400 },
    );
  }

  try {
    const word = await db.vocabWord.update({
      where: { id: body.wordId as number },
      data: {
        reviews: { increment: 1 },
        lastResult: body.result,
        lastSeenAt: new Date(),
      },
    });
    return NextResponse.json(word);
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
