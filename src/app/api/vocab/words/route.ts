import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { KIND_MODULE } from "@/lib/practice";
import { mergeSynonyms, parseSynonyms, wordKey } from "@/lib/vocab";

const KINDS = new Set(Object.keys(KIND_MODULE));

function str(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

// POST /api/vocab/words — save a word to the library.
// Body: { word, meaning?, example?, note?, synonyms?, folderId?,
//         sourceKind?, sourceRefId? }
// Dedupe is by lowercase `key`: saving a word that exists merges — fills
// fields that were empty, unions synonyms, and only moves folders when the
// request names one.
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const word = str(body.word, 80);
  if (!word) {
    return NextResponse.json({ error: "word is required" }, { status: 400 });
  }

  let folderId: number | null | undefined;
  if (body.folderId !== undefined) {
    if (body.folderId === null) {
      folderId = null;
    } else if (Number.isInteger(body.folderId) && (body.folderId as number) > 0) {
      const folder = await db.vocabFolder.findUnique({
        where: { id: body.folderId as number },
        select: { id: true },
      });
      if (!folder) {
        return NextResponse.json({ error: "folder not found" }, { status: 400 });
      }
      folderId = body.folderId as number;
    } else {
      return NextResponse.json({ error: "invalid folderId" }, { status: 400 });
    }
  }

  const sourceKind =
    typeof body.sourceKind === "string" && KINDS.has(body.sourceKind)
      ? body.sourceKind
      : null;
  const sourceRefId =
    sourceKind && Number.isInteger(body.sourceRefId) && (body.sourceRefId as number) > 0
      ? (body.sourceRefId as number)
      : null;
  const addedSynonyms = Array.isArray(body.synonyms)
    ? body.synonyms.filter((s): s is string => typeof s === "string").slice(0, 10)
    : [];

  const key = wordKey(word);
  const existing = await db.vocabWord.findUnique({ where: { key } });

  if (!existing) {
    const created = await db.vocabWord.create({
      data: {
        key,
        word,
        meaning: str(body.meaning, 300),
        example: str(body.example, 500),
        note: str(body.note, 500),
        synonyms: JSON.stringify(addedSynonyms),
        folderId: folderId ?? null,
        sourceKind,
        sourceRefId,
      },
    });
    return NextResponse.json(created, { status: 201 });
  }

  const merged = mergeSynonyms(parseSynonyms(existing.synonyms), addedSynonyms);
  const updated = await db.vocabWord.update({
    where: { key },
    data: {
      meaning: existing.meaning ?? str(body.meaning, 300),
      example: existing.example ?? str(body.example, 500),
      note: existing.note ?? str(body.note, 500),
      synonyms: JSON.stringify(merged),
      ...(folderId !== undefined ? { folderId } : {}),
      ...(existing.sourceKind ? {} : { sourceKind, sourceRefId }),
    },
  });
  return NextResponse.json(updated);
}
