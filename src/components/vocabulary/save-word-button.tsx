"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/** One-click save of a word from a drill result into the vocabulary library.
    Duplicate saves merge server-side (dedupe by lowercase key). */
export function SaveWordButton({
  word,
  meaning,
  example,
  synonyms,
  sourceKind,
  sourceRefId,
  className,
}: {
  word: string;
  meaning?: string;
  example?: string;
  synonyms?: string[];
  sourceKind?: string;
  sourceRefId?: number;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");

  async function save() {
    if (state !== "idle") return;
    setState("saving");
    try {
      const res = await fetch("/api/vocab/words", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word, meaning, example, synonyms, sourceKind, sourceRefId }),
      });
      setState(res.ok ? "saved" : "idle");
    } catch {
      setState("idle");
    }
  }

  return (
    <button
      onClick={save}
      disabled={state !== "idle"}
      title={state === "saved" ? "Saved to vocabulary" : `Save “${word}” to vocabulary`}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-input px-2.5 py-1 text-xs transition-colors",
        state === "saved"
          ? "border-[#b7e4c2] bg-positive-soft/60 text-[#04250e]"
          : "text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground",
        className,
      )}
    >
      {state === "saved" ? <Check size={11} /> : <Plus size={11} />}
      {word}
    </button>
  );
}
