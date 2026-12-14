import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { wordKey } from "@/lib/vocab";

function str(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

async function idFrom(params: Promise<{ id: string }>): Promise<number | null> {
  const { id } = await params;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// PATCH /api/vocab/words/[id] — edit a word or move it between folders.
// Body: { word?, meaning?, example?, note?, synonyms?, folderId? }
// folderId: number moves it, null unfiles it, omitted leaves it.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const wordId = await idFrom(params);
  if (!wordId) {
    return NextResponse.json({ error: "invalid id" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (body.word !== undefined) {
    const word = str(body.word, 80);
    if (!word) {
      return NextResponse.json({ error: "word cannot be empty" }, { status: 400 });
    }
    const clash = await db.vocabWord.findUnique({
      where: { key: wordKey(word) },
      select: { id: true },
    });
    if (clash && clash.id !== wordId) {
      return NextResponse.json(
        { error: "another entry already has this word" },
        { status: 409 },
      );
    }
    data.word = word;
    data.key = wordKey(word);
  }
  for (const f of ["meaning", "example", "note"] as const) {
    if (body[f] !== undefined) data[f] = str(body[f], f === "meaning" ? 300 : 500);
  }
  if (body.synonyms !== undefined) {
    if (!Array.isArray(body.synonyms)) {
      return NextResponse.json({ error: "synonyms must be an array" }, { status: 400 });
    }
    data.synonyms = JSON.stringify(
      body.synonyms.filter((s): s is string => typeof s === "string").slice(0, 10),
    );
  }
  if (body.folderId !== undefined) {
    if (body.folderId === null) {
      data.folderId = null;
    } else if (Number.isInteger(body.folderId) && (body.folderId as number) > 0) {
      const folder = await db.vocabFolder.findUnique({
        where: { id: body.folderId as number },
        select: { id: true },
      });
      if (!folder) {
        return NextResponse.json({ error: "folder not found" }, { status: 400 });
      }
      data.folderId = body.folderId;
    } else {
      return NextResponse.json({ error: "invalid folderId" }, { status: 400 });
    }
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }

  try {
    const word = await db.vocabWord.update({ where: { id: wordId }, data });
    return NextResponse.json(word);
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}

// DELETE /api/vocab/words/[id]
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const wordId = await idFrom(params);
  if (!wordId) {
    return NextResponse.json({ error: "invalid id" }, { status: 400 });
  }
  try {
    await db.vocabWord.delete({ where: { id: wordId } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
