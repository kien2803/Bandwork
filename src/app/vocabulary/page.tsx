import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Panel, PanelTitle } from "@/components/panel";
import {
  VocabularyBrowser,
  type VocabFolderVM,
  type VocabWordVM,
} from "@/components/vocabulary/browser";
import { getVocabData, parseSynonyms } from "@/lib/vocab";
import { KIND_HREF, KIND_NOUN, type Kind } from "@/lib/practice";

export default async function VocabularyPage() {
  const { folders, words, stats } = await getVocabData();

  const folderName = new Map(folders.map((f) => [f.id, f.name]));
  const folderVMs: VocabFolderVM[] = folders.map((f) => ({
    id: f.id,
    name: f.name,
    topic: f.topic,
    count: f._count.words,
  }));
  const wordVMs: VocabWordVM[] = words.map((w) => ({
    id: w.id,
    word: w.word,
    meaning: w.meaning,
    example: w.example,
    note: w.note,
    synonyms: parseSynonyms(w.synonyms),
    folderId: w.folderId,
    folderName: w.folderId != null ? (folderName.get(w.folderId) ?? null) : null,
    sourceLabel:
      w.sourceKind && KIND_NOUN[w.sourceKind as Kind]
        ? KIND_NOUN[w.sourceKind as Kind]
        : null,
    href:
      w.sourceKind && w.sourceRefId && KIND_HREF[w.sourceKind as Kind]
        ? KIND_HREF[w.sourceKind as Kind](w.sourceRefId)
        : null,
    reviews: w.reviews,
    lastResult: w.lastResult,
    lastSeen: w.lastSeenAt?.toISOString() ?? null,
    addedAt: w.createdAt.toISOString(),
  }));

  const tiles = [
    { label: "Words", value: stats.total },
    { label: "Folders", value: folders.length },
    { label: "Never reviewed", value: stats.neverReviewed },
    { label: "Weak (Again)", value: stats.weak },
  ];

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pb-10 pt-6 md:px-6 md:pt-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.01em]">
            Vocabulary
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Words you save from drills or add yourself, grouped into topic
            folders. Review them as flashcards.
          </p>
        </div>
        <Link
          href="/vocabulary/review"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          Review flashcards
          <ArrowRight size={14} />
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-[18px] bg-panel p-4">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className="num mt-1 text-2xl font-medium tracking-[-0.01em]">
              {t.value}
            </p>
          </div>
        ))}
      </div>

      <Panel className="mt-4">
        <PanelTitle>Your words</PanelTitle>
        <div className="mt-3">
          <VocabularyBrowser folders={folderVMs} words={wordVMs} />
        </div>
      </Panel>
    </div>
  );
}
