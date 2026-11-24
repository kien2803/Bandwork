import { db } from "@/lib/db";

// The error notebook. Attempts are the source of truth; this module derives
// typed error entries from them (see deriveErrors / logErrorsFromAttempt).
//
// Each derived error has a `sig` — a stable dedupe signature. The same sig
// seen again bumps the existing entry's occurrence count and appends an
// ErrorOccurrence row, instead of creating a duplicate entry. Errors that
// represent a *pattern* (e.g. dropping articles anywhere) use a kind-level
// sig so they accumulate across exercises; errors tied to one exercise use
// a per-exercise sig so the notebook can link back to it.

// --- Category taxonomy ------------------------------------------------------

export const ERROR_CATEGORIES = {
  grammar: "Grammar",
  vocabulary: "Vocabulary",
  spelling: "Spelling",
  paraphrasing: "Paraphrasing",
  "sentence-structure": "Sentence structure",
  coherence: "Coherence",
  pronunciation: "Pronunciation",
  fluency: "Fluency",
  listening: "Listening comprehension",
  reading: "Reading comprehension",
} as const;

export type ErrorCategory = keyof typeof ERROR_CATEGORIES;

export function categoryLabel(category: string): string {
  return (
    ERROR_CATEGORIES[category as ErrorCategory] ??
    category.replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

/** ErrorFix.mistake labels → broad category. Unknown labels fall back to
    grammar, the safe bucket for sentence-level writing fixes. */
const MISTAKE_CATEGORY: Record<string, ErrorCategory> = {
  "word repetition": "vocabulary",
  "basic vocabulary": "vocabulary",
  "simple sentence chains": "sentence-structure",
  "subject–verb agreement": "grammar",
  articles: "grammar",
  "word form": "grammar",
  "double comparative": "grammar",
  overgeneralisation: "coherence",
};

const SPEAKING_CATEGORY: Record<string, ErrorCategory> = {
  fluency: "fluency",
  pronunciation: "pronunciation",
  lexical: "vocabulary",
  grammar: "grammar",
};

const ARTICLES = new Set(["the", "a", "an"]);
const PREPOSITIONS = new Set(
  "of to in on for with at by from about between through during under over against without within".split(
    " ",
  ),
);

// --- Derivation (pure) ------------------------------------------------------

interface AttemptLike {
  module: string;
  kind: string;
  refId: number;
  score: number | null;
}

type Detail = Record<string, unknown> | null;

/** Exercise rows the deriver may need for titles/explanations. Fetched by the
    caller so this stays a pure function. */
export interface DeriveRefs {
  errorFix?: {
    mistake: string;
    flawed: string;
    corrected: string;
    explanation: string;
  } | null;
  synonym?: {
    targetWord: string;
    answerWord: string;
    explanation: string | null;
  } | null;
  choice?: { original: string; options: string; correct: number } | null;
  listenChoice?: {
    title: string;
    audio: string;
    options: string;
    correct: number;
  } | null;
  dictationClip?: { title: string } | null;
}

export interface DerivedError {
  sig: string;
  category: ErrorCategory;
  title: string;
  refId: number | null;
  excerpt: string | null;
  note: string | null;
}

export interface DeriveResult {
  entries: DerivedError[];
  /** sigs whose matching open entries should be marked resolved */
  resolve: string[];
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : null;
}

function missingWords(detail: Detail): string[] {
  const m = detail?.missing;
  return Array.isArray(m)
    ? m.filter((w): w is string => typeof w === "string")
    : [];
}

function quoted(words: string[]): string {
  return `missed: ${[...new Set(words)].map((w) => `“${w}”`).join(", ")}`;
}

function clip(s: string, n = 140): string {
  return s.length > n ? s.slice(0, n).trimEnd() + "…" : s;
}

function title(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

function parseOptions(json: string): string[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function pickedNote(
  detail: Detail,
  options: string[],
  correct: number,
): string | null {
  const picked = detail?.picked;
  if (typeof picked !== "number" || options[picked] === undefined) return null;
  return `You chose “${clip(options[picked], 80)}” — the matching one was “${clip(options[correct] ?? "", 80)}”.`;
}

/** Derive notebook entries + resolve-signals from one recorded attempt.
    Pure: no DB access, fully unit-testable. */
export function deriveErrors(
  attempt: AttemptLike,
  detail: Detail,
  refs: DeriveRefs = {},
): DeriveResult {
  const entries: DerivedError[] = [];
  const resolve: string[] = [];
  const score = attempt.score;

  switch (attempt.kind) {
    case "errorfix": {
      const item = refs.errorFix;
      if (!item || score == null) break;
      const sig = `errorfix:${attempt.refId}`;
      if (score >= 90) {
        resolve.push(sig);
      } else if (score < 85) {
        entries.push({
          sig,
          category: MISTAKE_CATEGORY[item.mistake] ?? "grammar",
          title: title(item.mistake),
          refId: attempt.refId,
          excerpt: str(detail?.answer) ?? clip(item.flawed),
          note: `Corrected: “${clip(item.corrected, 110)}”\n${item.explanation}`,
        });
      }
      break;
    }

    case "paraphrase": {
      if (score == null) break;
      const sig = "paraphrase:unchanged-wording";
      if (score >= 75) {
        resolve.push(sig);
      } else if (score < 55) {
        entries.push({
          sig,
          category: "paraphrasing",
          title: "Too close to the original",
          refId: attempt.refId,
          excerpt: str(detail?.answer),
          note: "Too much of the original survived — swap the highlighted words and rebuild the opening.",
        });
      }
      break;
    }

    case "copy":
    case "dictation": {
      const missed = missingWords(detail);
      const art = missed.filter((w) => ARTICLES.has(w.toLowerCase()));
      const prep = missed.filter((w) => PREPOSITIONS.has(w.toLowerCase()));
      const kind = attempt.kind;
      if (art.length > 0) {
        entries.push({
          sig: `${kind}:articles`,
          category: "grammar",
          title:
            kind === "dictation"
              ? "Dropped articles while listening"
              : "Dropped articles from memory",
          refId: attempt.refId,
          excerpt: quoted(art),
          note: "You dropped articles when reproducing the text — 'the', 'a' and 'an' all carry marks.",
        });
      } else if ((score ?? 0) >= 95) {
        resolve.push(`${kind}:articles`);
      }
      if (prep.length > 0) {
        entries.push({
          sig: `${kind}:prepositions`,
          category: "grammar",
          title:
            kind === "dictation"
              ? "Dropped prepositions while listening"
              : "Dropped prepositions from memory",
          refId: attempt.refId,
          excerpt: quoted(prep),
          note: "Missing prepositions — the small function words like 'of', 'in', 'for' slip easily.",
        });
      } else if ((score ?? 0) >= 95) {
        resolve.push(`${kind}:prepositions`);
      }
      if (kind === "dictation") {
        const sig = `dictation:${attempt.refId}:missed-words`;
        if (score != null && score < 70 && missed.length > 0) {
          const name = refs.dictationClip?.title;
          entries.push({
            sig,
            category: "listening",
            title: name
              ? `Missed words · ${name}`
              : "Missed words in dictation",
            refId: attempt.refId,
            excerpt: quoted(missed.slice(0, 6)),
            note: "Words your ear dropped. Replay the clip and read them aloud.",
          });
        } else if ((score ?? 0) >= 90 && missed.length === 0) {
          resolve.push(sig);
        }
      }
      break;
    }

    case "synonym": {
      const ex = refs.synonym;
      if (!ex || score == null) break;
      const sig = `synonym:${attempt.refId}`;
      if (score >= 100) {
        resolve.push(sig);
      } else if (score < 75) {
        entries.push({
          sig,
          category: "vocabulary",
          title: `“${ex.targetWord}” ↔ “${ex.answerWord}”`,
          refId: attempt.refId,
          excerpt: `Didn't connect “${ex.targetWord}” with “${ex.answerWord}”.`,
          note: ex.explanation,
        });
      }
      break;
    }

    case "choice": {
      const ex = refs.choice;
      if (!ex || score == null) break;
      const sig = `choice:${attempt.refId}`;
      if (score >= 100) {
        resolve.push(sig);
      } else if (score < 75) {
        const options = parseOptions(ex.options);
        entries.push({
          sig,
          category: "reading",
          title: "Paraphrase recognition",
          refId: attempt.refId,
          excerpt: clip(ex.original),
          note:
            pickedNote(detail, options, ex.correct) ??
            "Picked an option that changed the meaning. A true paraphrase keeps the meaning, not just the words.",
        });
      }
      break;
    }

    case "listenchoice": {
      const ex = refs.listenChoice;
      if (!ex || score == null) break;
      const sig = `listenchoice:${attempt.refId}`;
      if (score >= 100) {
        resolve.push(sig);
      } else if (score < 75) {
        const options = parseOptions(ex.options);
        entries.push({
          sig,
          category: "listening",
          title: `Listen & choose · ${ex.title}`,
          refId: attempt.refId,
          excerpt: `Heard: “${clip(ex.audio, 110)}”`,
          note:
            pickedNote(detail, options, ex.correct) ??
            "Chose an option that changed what the sentence said.",
        });
      }
      break;
    }

    case "shadowing": {
      const a = detail?.assessment;
      if (a && typeof a === "object") {
        for (const [key, level] of Object.entries(
          a as Record<string, number>,
        )) {
          const sig = `shadowing:${key}`;
          if (level === 1) {
            entries.push({
              sig,
              category: SPEAKING_CATEGORY[key] ?? "fluency",
              title: `${title(key)} — self-check`,
              refId: attempt.refId,
              excerpt: null,
              note: `You rated your ${key} “Needs work” after shadowing.`,
            });
          } else if (level === 3) {
            resolve.push(sig);
          }
        }
      }
      break;
    }
  }

  return { entries, resolve };
}

// --- Persistence ------------------------------------------------------------

/** Merge decision for an existing entry hit by a new occurrence. Reopens a
    resolved entry (the weakness came back) and refreshes the representative
    fields. Pure — unit-tested. */
export function mergeOccurrence(
  derived: DerivedError,
): {
  occurrences: { increment: 1 };
  lastSeenAt: Date;
  resolved: false;
  refId: number | null;
  excerpt: string | null;
  note: string | null;
} {
  return {
    occurrences: { increment: 1 },
    lastSeenAt: new Date(),
    resolved: false,
    refId: derived.refId,
    excerpt: derived.excerpt,
    note: derived.note,
  };
}

async function fetchRefs(attempt: AttemptLike): Promise<DeriveRefs> {
  switch (attempt.kind) {
    case "errorfix":
      return {
        errorFix: await db.errorFix.findUnique({
          where: { id: attempt.refId },
        }),
      };
    case "synonym":
      return {
        synonym: await db.synonymExercise.findUnique({
          where: { id: attempt.refId },
        }),
      };
    case "choice":
      return {
        choice: await db.paraphraseChoice.findUnique({
          where: { id: attempt.refId },
        }),
      };
    case "listenchoice":
      return {
        listenChoice: await db.listenChoice.findUnique({
          where: { id: attempt.refId },
        }),
      };
    case "dictation":
      return {
        dictationClip: await db.dictationClip.findUnique({
          where: { id: attempt.refId },
          select: { title: true },
        }),
      };
    default:
      return {};
  }
}

/** Persist the derived errors for a recorded attempt: upsert entries by sig,
    append an occurrence row each time, and apply resolve-signals. One
    transaction so a partial failure can't leave half-written state. */
export async function logErrorsFromAttempt(
  attempt: AttemptLike & { id: number },
  detail: Detail,
) {
  const refs = await fetchRefs(attempt);
  const { entries, resolve } = deriveErrors(attempt, detail, refs);
  if (entries.length === 0 && resolve.length === 0) return;

  await db.$transaction(async (tx) => {
    for (const e of entries) {
      const entry = await tx.errorEntry.upsert({
        where: { sig: e.sig },
        create: {
          sig: e.sig,
          category: e.category,
          title: e.title,
          module: attempt.module,
          kind: attempt.kind,
          refId: e.refId,
          excerpt: e.excerpt,
          note: e.note,
          occurrences: 1,
        },
        update: {
          ...mergeOccurrence(e),
          title: e.title,
          category: e.category,
          kind: attempt.kind,
          module: attempt.module,
        },
        select: { id: true },
      });
      await tx.errorOccurrence.create({
        data: { entryId: entry.id, attemptId: attempt.id, excerpt: e.excerpt },
      });
    }
    if (resolve.length > 0) {
      await tx.errorEntry.updateMany({
        where: { sig: { in: resolve }, resolved: false },
        data: { resolved: true },
      });
    }
  });
}

/** Where to send the learner to work on an entry. Per-exercise sigs link
    straight to that drill; anything else falls back to the module page. */
export function drillHref(
  kind: string,
  refId: number | null,
  module?: string,
): string {
  const byKind: Record<string, (id: number) => string> = {
    copy: (id) => `/writing/copy/${id}`,
    paraphrase: (id) => `/writing/paraphrase/${id}`,
    errorfix: (id) => `/writing/mistakes/${id}`,
    synonym: (id) => `/reading/synonym/${id}`,
    choice: (id) => `/reading/choice/${id}`,
    dictation: (id) => `/listening/dictation/${id}`,
    listenchoice: (id) => `/listening/choice/${id}`,
    shadowing: (id) => `/speaking/shadowing/${id}`,
  };
  if (refId != null && byKind[kind]) return byKind[kind](refId);
  const mod =
    module ??
    {
      copy: "writing",
      paraphrase: "writing",
      errorfix: "writing",
      synonym: "reading",
      choice: "reading",
      dictation: "listening",
      listenchoice: "listening",
      shadowing: "speaking",
    }[kind] ??
    "writing";
  return `/${mod}`;
}
