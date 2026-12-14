# Bandwork — IELTS practice

An MVP IELTS practice web app for learners around band 5.5 aiming for 6.5–7.0.
It prioritises active drills over passive content:

- **Writing** — copy band-7 sample essays (Task 1 & 2) from memory and diff your
  version word-by-word against the original; paraphrase sentences/paragraphs and
  get a "what stayed the same" analysis (kept words, copied chunks, same-opening
  warning) plus improvement tips and model answers; fix common mistakes: correct
  a typical band-5 sentence and read why.
- **Reading** — synonym finder (tap the word in the passage the question
  paraphrases) and paraphrase recognition (pick the option that keeps the
  meaning).
- **Listening** — dictation: play a clip, type what you hear, see a highlighted
  diff and an accuracy score; listen & choose: hear a sentence and pick the
  option that keeps its meaning.
- **Speaking** — shadowing: play a model answer (whole or sentence-by-sentence),
  record yourself, replay and compare, then rate Fluency / Pronunciation /
  Lexical / Grammar on a self-check that is saved with the attempt.
- **Dashboard** — progress: exercises done per module, drills today, recent
  activity, the "band track" from 5.5 toward 7.0, plus a weakness check with
  the learner's most common error category and a recommended next drill.
- **Error notebook** — every mistake the app catches, deduplicated into
  recurring-error entries with occurrence history: search, filter by skill /
  category / status, sort by frequency or recency, mark errors reviewed, and
  see where errors cluster and which ones repeat most.
- **Vocabulary library** — save words from drill results (missed dictation /
  copy words, synonym pairs) or add them by hand, group them into optional
  topic folders, and review them as flashcards with a 3-level self-rating
  that feeds the weakest-first session order.

## Tech stack

- Next.js 15 (App Router) + TypeScript + Tailwind CSS v4 + shadcn/ui
- SQLite via Prisma (`prisma/dev.db`)
- Web Speech API (`speechSynthesis`) for clip playback — swap `speak()` in
  `src/lib/speech.ts` for `<audio>` elements when real recordings are added
- MediaRecorder API for speaking recordings (stored in-browser only)
- No auth: progress is stored in the `Attempt` table for a single implicit user

## Run it

```bash
npm install
npm run db:migrate    # creates prisma/dev.db and applies migrations
npm run db:seed       # loads exercise content
npm run dev           # http://localhost:3000
```

Reset content at any time with `npm run db:seed` (it clears attempts and
notebook entries too). Run the unit tests with `npm test`.

If you have a dev.db created before migrations existed (`npx prisma db push`),
baseline it once so `migrate dev` can apply the error-intelligence migration
without resetting — it preserves your attempts and notebook rows:

```bash
npx prisma migrate resolve --applied "20261124141848_init"
npm run db:migrate
```

## Project structure

```
prisma/
  schema.prisma        # exercise tables + polymorphic Attempt log
                       # + ErrorEntry (deduplicated recurring errors)
                       # + ErrorOccurrence (per-catch history → Attempt)
  migrations/          # init baseline + error-intelligence transform
  seed.ts              # 6 essays, 8 paraphrases (sentence + paragraph level),
                       # 8 error fixes, 8 synonyms, 8 choices, 6 dictation
                       # clips, 6 listen & choose, 6 shadowing clips
src/
  app/
    page.tsx                     # dashboard
    notebook/page.tsx            # error notebook: stats, weakness analysis,
                                 # searchable/filterable error list
    writing/                     # module list + copy/[id] + paraphrase/[id]
                                 # + mistakes/[id] (fix common mistakes)
    reading/                     # module list + synonym/[id] + choice/[id]
    listening/                   # module list + dictation/[id] + choice/[id]
    speaking/                    # module list + shadowing/[id]
    vocabulary/                  # word library + folders + review/[?folder]
    api/attempts/route.ts        # POST an attempt (validated)
    api/errors/[id]/route.ts     # PATCH review state on a notebook entry
    api/vocab/                   # words + folders CRUD, POST review rating
  components/
    shell.tsx                    # sidebar + top bar + mobile nav sheet
    band-track.tsx               # signature element: 5.5 → 7.0 progress scale
    panel.tsx                    # tonal panel primitives
    diff-view.tsx                # word-diff renderer
    exercise-list.tsx            # list rows with done/score state
    attempt-history.tsx          # per-exercise attempt log
    notebook/browser.tsx         # search / filter / sort / review UI (client)
    practice/                    # the eight drill UIs (client components)
    ui/                          # shadcn/ui primitives
  lib/
    db.ts                        # Prisma client
    diff.ts                      # word-level LCS diff + accuracy
    paraphrase-check.ts          # kept-word / copied-chunk / opening analysis
    practice.ts                  # progress queries, labels, next-up
    speech.ts                    # Web Speech API wrapper
    attempt.ts                   # client-side attempt recorder
    errors.ts                    # error taxonomy + attempt→entry derivation
                                 # + dedupe logging (pure, tested)
    insights.ts                  # aggregation, weakness analysis,
                                 # recommendations (pure, tested)
    vocab.ts                     # word dedupe keys, synonym merge,
                                 # flashcard ordering (pure, tested)
```

## Notes for the next iteration

- Attempts are written via `POST /api/attempts`; the dashboard and each detail
  page read them for progress and history.
- `score` is 0–100 (diff accuracy, paraphrase degree, self-check average, or
  100/50/0 for right/late-right/revealed).
- Notebook entries are derived from attempts by `logErrorsFromAttempt`: each
  derived error carries a dedupe `sig` (per-exercise like `errorfix:4`, or
  pattern-level like `dictation:articles` and `paraphrase:unchanged-wording`).
  A repeat upserts the entry (+1 occurrence, appends an `ErrorOccurrence`
  linked to the attempt, reopens it if resolved); strong attempts resolve the
  matching sigs.
- To use real audio: add a `audioUrl` field to `DictationClip`/`ShadowingClip`,
  serve files from `/public/audio`, and replace `speak()` calls.
- Vocabulary words dedupe by lowercase `key`: re-saving an existing word
  merges (fills empty fields, unions synonyms, only moves folders when one is
  named). Flashcard order is never-reviewed → rated-again → least recent.
