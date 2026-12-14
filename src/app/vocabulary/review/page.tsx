import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getReviewWords, parseSynonyms } from "@/lib/vocab";
import {
  FlashcardReview,
  type FlashcardWord,
} from "@/components/vocabulary/flashcards";
import { DetailHeader } from "@/components/detail-header";

export default async function VocabularyReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string }>;
}) {
  const { folder } = await searchParams;
  const folderId = folder != null ? Number(folder) : null;
  // Non-numeric param → treat as "all words"; numeric but missing → 404.
  const wantsFolder =
    folderId != null && Number.isInteger(folderId) && folderId > 0;
  const folderRow = wantsFolder
    ? await db.vocabFolder.findUnique({ where: { id: folderId } })
    : null;
  if (wantsFolder && !folderRow) notFound();

  const words = await getReviewWords(folderRow?.id ?? null);

  const cards: FlashcardWord[] = words.map((w) => ({
    id: w.id,
    word: w.word,
    meaning: w.meaning,
    example: w.example,
    note: w.note,
    synonyms: parseSynonyms(w.synonyms),
    reviews: w.reviews,
    lastResult: w.lastResult,
  }));

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-10 pt-6 md:px-6 md:pt-8">
      <DetailHeader
        backHref="/vocabulary"
        backLabel="Vocabulary"
        title={folderRow ? `Review — ${folderRow.name}` : "Review flashcards"}
        meta={`${cards.length} card${cards.length === 1 ? "" : "s"} in this session · weakest first`}
      />
      <FlashcardReview
        words={cards}
        folderName={folderRow?.name ?? null}
      />
    </div>
  );
}
