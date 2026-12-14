import { db } from "@/lib/db";

// Personal vocabulary library. Words are added manually or saved from
// drills, optionally grouped into topic folders, and reviewed as flashcards.
//
// The pure parts (wordKey, mergeSynonyms, reviewOrder, reviewStats) take
// plain row-shaped inputs so they are unit-testable without a database.

/** Dedupe key for a word — trimmed lowercase so "The" and "the" collide. */
export function wordKey(word: string): string {
  return word.trim().toLowerCase();
}

export function parseSynonyms(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

/** Union of two synonym lists, case-insensitive on the first occurrence. */
export function mergeSynonyms(existing: string[], added: string[]): string[] {
  const seen = new Set(existing.map((s) => s.toLowerCase()));
  const out = [...existing];
  for (const s of added) {
    const t = s.trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out;
}

export interface WordRow {
  id: number;
  key: string;
  word: string;
  meaning: string | null;
  example: string | null;
  note: string | null;
  synonyms: string; // JSON array
  folderId: number | null;
  sourceKind: string | null;
  sourceRefId: number | null;
  reviews: number;
  lastResult: number | null; // 1 again · 2 getting there · 3 know it
  lastSeenAt: Date | null;
  createdAt: Date;
}

export const REVIEW_LEVELS = [
  { value: 1, label: "Again", hint: "didn't remember" },
  { value: 2, label: "Getting there", hint: "almost had it" },
  { value: 3, label: "Know it", hint: "recalled easily" },
] as const;

/** Flashcard order: never-reviewed first, then weakest, then least
    recently seen — so a session front-loads what needs attention. */
export function reviewOrder<T extends Pick<WordRow, "reviews" | "lastResult" | "lastSeenAt" | "createdAt">>(
  words: T[],
): T[] {
  const seen = (w: T) => w.lastSeenAt?.getTime() ?? w.createdAt.getTime();
  return [...words].sort((a, b) => {
    const aFresh = a.reviews === 0 ? 0 : 1;
    const bFresh = b.reviews === 0 ? 0 : 1;
    if (aFresh !== bFresh) return aFresh - bFresh;
    const aWeak = a.lastResult === 1 ? 0 : 1;
    const bWeak = b.lastResult === 1 ? 0 : 1;
    if (aWeak !== bWeak) return aWeak - bWeak;
    return seen(a) - seen(b);
  });
}

export interface VocabStats {
  total: number;
  unfiled: number;
  neverReviewed: number;
  weak: number; // lastResult === 1
  known: number; // lastResult === 3
}

export function reviewStats(words: Pick<WordRow, "folderId" | "reviews" | "lastResult">[]): VocabStats {
  return {
    total: words.length,
    unfiled: words.filter((w) => w.folderId == null).length,
    neverReviewed: words.filter((w) => w.reviews === 0).length,
    weak: words.filter((w) => w.lastResult === 1).length,
    known: words.filter((w) => w.lastResult === 3).length,
  };
}

// --- DB loaders -------------------------------------------------------------

export async function getVocabData() {
  const [folders, words] = await Promise.all([
    db.vocabFolder.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { words: true } } },
    }),
    db.vocabWord.findMany({ orderBy: { createdAt: "desc" } }),
  ]);
  return { folders, words, stats: reviewStats(words) };
}

export async function getReviewWords(folderId: number | null) {
  const words = await db.vocabWord.findMany({
    where: folderId == null ? {} : { folderId },
  });
  return reviewOrder(words);
}
