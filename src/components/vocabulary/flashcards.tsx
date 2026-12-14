"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel, PanelTitle } from "@/components/panel";
import { REVIEW_LEVELS } from "@/lib/vocab";
import { cn } from "@/lib/utils";

export interface FlashcardWord {
  id: number;
  word: string;
  meaning: string | null;
  example: string | null;
  note: string | null;
  synonyms: string[];
  reviews: number;
  lastResult: number | null;
}

export function FlashcardReview({
  words,
  folderName,
}: {
  words: FlashcardWord[];
  folderName: string | null;
}) {
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [tally, setTally] = useState<Record<number, number>>({ 1: 0, 2: 0, 3: 0 });
  const [round, setRound] = useState(0);
  const [queue, setQueue] = useState(words);
  const [weakIds, setWeakIds] = useState<number[]>([]);

  const card = queue[idx];
  const done = idx >= queue.length;
  const total = queue.length;

  async function rate(result: number) {
    if (!card) return;
    fetch("/api/vocab/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wordId: card.id, result }),
    }).catch(() => {});
    setTally((t) => ({ ...t, [result]: t[result] + 1 }));
    if (result === 1) setWeakIds((ids) => [...ids, card.id]);
    setFlipped(false);
    setIdx((i) => i + 1);
  }

  function restart(onlyWeak: boolean) {
    setQueue(onlyWeak ? queue.filter((w) => weakIds.includes(w.id)) : words);
    setIdx(0);
    setFlipped(false);
    setTally({ 1: 0, 2: 0, 3: 0 });
    setWeakIds([]);
    setRound((r) => r + 1);
  }

  if (queue.length === 0) {
    return (
      <Panel>
        <PanelTitle>Nothing to review</PanelTitle>
        <p className="mt-3 text-[13px] leading-5 text-muted-foreground">
          {folderName
            ? `The “${folderName}” folder has no words yet.`
            : "Your library is empty. Save words from drills or add them on the Vocabulary page."}
        </p>
        <Link
          href="/vocabulary"
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-input px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-muted-foreground/40"
        >
          Go to library
        </Link>
      </Panel>
    );
  }

  if (done) {
    return (
      <Panel>
        <PanelTitle>Session done</PanelTitle>
        <p className="mt-3 text-sm text-foreground">
          You reviewed {total} {total === 1 ? "card" : "cards"}
          {folderName ? ` in “${folderName}”` : ""}.
        </p>
        <div className="num mt-3 flex gap-4 text-sm">
          {REVIEW_LEVELS.map((l) => (
            <span key={l.value} className="text-muted-foreground">
              {tally[l.value]} {l.label.toLowerCase()}
            </span>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-rule pt-4">
          {weakIds.length > 0 && (
            <Button size="sm" onClick={() => restart(true)}>
              Review the {weakIds.length}{" "}
              {weakIds.length === 1 ? "card" : "cards"} you missed
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => restart(false)}>
            <RotateCcw size={13} />
            Go again (all)
          </Button>
          <Link href="/vocabulary">
            <Button variant="secondary" size="sm">
              Back to library
            </Button>
          </Link>
        </div>
      </Panel>
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
        <span className="num">
          Card {idx + 1} of {total}
          {round > 0 && ` · round ${round + 1}`}
        </span>
        <span className="num">
          {total - idx - 1} left after this
        </span>
      </div>

      <button
        onClick={() => setFlipped((f) => !f)}
        className="flex min-h-[240px] w-full flex-col items-center justify-center rounded-xl bg-panel p-8 text-center transition-colors hover:bg-[#f5f4ef]"
      >
        <p className="font-serif text-[34px] leading-tight text-foreground">
          {card.word}
        </p>
        {!flipped && card.synonyms.length > 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            {card.synonyms.length} related{" "}
            {card.synonyms.length === 1 ? "word" : "words"}
          </p>
        )}
        {flipped && (
          <div className="mt-4 max-w-[480px]">
            {card.synonyms.length > 0 && (
              <p className="num text-sm text-teal">
                ≈ {card.synonyms.join(", ")}
              </p>
            )}
            {card.meaning && (
              <p className="mt-2 text-[15px] leading-6 text-foreground">
                {card.meaning}
              </p>
            )}
            {card.example && (
              <p className="mt-2 text-sm italic leading-6 text-muted-foreground">
                “{card.example}”
              </p>
            )}
            {card.note && (
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {card.note}
              </p>
            )}
            {!card.meaning && !card.example && !card.note && (
              <p className="mt-2 text-sm text-muted-foreground">
                No details saved yet — add a meaning or example on the
                Vocabulary page.
              </p>
            )}
          </div>
        )}
        <p className="mt-6 text-xs text-muted-foreground">
          {flipped ? "Tap to hide" : "Tap to reveal"}
        </p>
      </button>

      <div className="mt-4">
        {flipped ? (
          <div className="grid grid-cols-3 gap-2">
            {REVIEW_LEVELS.map((l) => (
              <button
                key={l.value}
                onClick={() => rate(l.value)}
                className={cn(
                  "rounded-full border px-3 py-2.5 text-sm font-medium transition-colors",
                  l.value === 1 &&
                    "border-[#f0b4ae] bg-negative-soft/60 text-[#7a1d14] hover:bg-negative-soft",
                  l.value === 2 &&
                    "border-[#f0d8a8] bg-warning-soft text-[#92400e]",
                  l.value === 3 &&
                    "border-[#b7e4c2] bg-positive-soft/60 text-[#04250e] hover:bg-positive-soft",
                )}
              >
                {l.label}
                <span className="mt-0.5 block text-xs font-normal opacity-80">
                  {l.hint}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Button onClick={() => setFlipped(true)} className="w-full">
            <Check size={14} />
            Show answer
          </Button>
        )}
      </div>
    </div>
  );
}
