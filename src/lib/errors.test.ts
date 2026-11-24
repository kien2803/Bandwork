import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveErrors, mergeOccurrence } from "@/lib/errors";

// deriveErrors is pure: these tests cover the attempt → error-entry rules
// for every exercise kind, including dedupe signatures and resolve signals.

const errorFix = {
  mistake: "articles",
  flawed: "The pollution is bad and the people need the transport.",
  corrected: "Pollution is bad and people need transport.",
  explanation: "Generic plurals take no article.",
};

test("errorfix below 85 logs an entry keyed to the exercise", () => {
  const r = deriveErrors(
    { module: "writing", kind: "errorfix", refId: 5, score: 60 },
    { answer: "The pollution is bad and the people need transport." },
    { errorFix },
  );
  assert.equal(r.entries.length, 1);
  assert.equal(r.entries[0].sig, "errorfix:5");
  assert.equal(r.entries[0].category, "grammar");
  assert.equal(r.entries[0].refId, 5);
  assert.match(r.entries[0].note ?? "", /Corrected/);
  assert.equal(r.resolve.length, 0);
});

test("errorfix 90+ resolves the same sig instead of logging", () => {
  const r = deriveErrors(
    { module: "writing", kind: "errorfix", refId: 5, score: 95 },
    {},
    { errorFix },
  );
  assert.equal(r.entries.length, 0);
  assert.deepEqual(r.resolve, ["errorfix:5"]);
});

test("errorfix mistake labels map onto the broad taxonomy", () => {
  const vocab = deriveErrors(
    { module: "writing", kind: "errorfix", refId: 1, score: 40 },
    {},
    { errorFix: { ...errorFix, mistake: "word repetition" } },
  );
  assert.equal(vocab.entries[0].category, "vocabulary");
  const chains = deriveErrors(
    { module: "writing", kind: "errorfix", refId: 3, score: 40 },
    {},
    { errorFix: { ...errorFix, mistake: "simple sentence chains" } },
  );
  assert.equal(chains.entries[0].category, "sentence-structure");
});

test("paraphrase under 55 is one recurring pattern entry", () => {
  const a = deriveErrors(
    { module: "writing", kind: "paraphrase", refId: 1, score: 30 },
    { answer: "the original words" },
  );
  const b = deriveErrors(
    { module: "writing", kind: "paraphrase", refId: 7, score: 20 },
    { answer: "different exercise, same habit" },
  );
  assert.equal(a.entries[0].sig, "paraphrase:unchanged-wording");
  assert.equal(a.entries[0].sig, b.entries[0].sig); // dedupes across exercises
  assert.equal(a.entries[0].category, "paraphrasing");
});

test("paraphrase 75+ resolves the pattern", () => {
  const r = deriveErrors(
    { module: "writing", kind: "paraphrase", refId: 1, score: 80 },
    {},
  );
  assert.deepEqual(r.resolve, ["paraphrase:unchanged-wording"]);
});

test("dictation splits article / preposition misses into grammar entries", () => {
  const r = deriveErrors(
    { module: "listening", kind: "dictation", refId: 2, score: 55 },
    { missing: ["the", "of", "in", "serious"] },
    { dictationClip: { title: "Cities" } },
  );
  const sigs = r.entries.map((e) => e.sig);
  assert.ok(sigs.includes("dictation:articles"));
  assert.ok(sigs.includes("dictation:prepositions"));
  assert.ok(sigs.includes("dictation:2:missed-words"));
  const missed = r.entries.find((e) => e.sig === "dictation:2:missed-words");
  assert.equal(missed?.category, "listening");
  assert.match(missed?.title ?? "", /Cities/);
});

test("clean dictation >=95 resolves function-word entries", () => {
  const r = deriveErrors(
    { module: "listening", kind: "dictation", refId: 2, score: 97 },
    { missing: [] },
  );
  assert.ok(r.resolve.includes("dictation:articles"));
  assert.ok(r.resolve.includes("dictation:prepositions"));
  assert.equal(r.entries.length, 0);
});

test("nailing a dictation clip resolves its missed-words entry", () => {
  const r = deriveErrors(
    { module: "listening", kind: "dictation", refId: 5, score: 92 },
    { missing: [] },
  );
  assert.ok(r.resolve.includes("dictation:5:missed-words"));
  // but a low score with a missing list keeps logging instead
  const bad = deriveErrors(
    { module: "listening", kind: "dictation", refId: 5, score: 60 },
    { missing: ["survey"] },
  );
  assert.equal(bad.entries[0].sig, "dictation:5:missed-words");
  assert.equal(bad.resolve.length, 0);
});

test("copy drills track function words under their own sigs", () => {
  const r = deriveErrors(
    { module: "writing", kind: "copy", refId: 1, score: 80 },
    { missing: ["the", "a"] },
  );
  assert.equal(r.entries.length, 1);
  assert.equal(r.entries[0].sig, "copy:articles");
  assert.equal(r.entries[0].category, "grammar");
  // distinct from the dictation signature — dedupe is per drill type
  assert.notEqual(r.entries[0].sig, "dictation:articles");
});

test("synonym miss logs a vocabulary entry; first-try correct resolves it", () => {
  const miss = deriveErrors(
    { module: "reading", kind: "synonym", refId: 3, score: 50 },
    {},
    {
      synonym: {
        targetWord: "built",
        answerWord: "constructed",
        explanation: "'Construct' is formal 'build'.",
      },
    },
  );
  assert.equal(miss.entries[0].sig, "synonym:3");
  assert.equal(miss.entries[0].category, "vocabulary");

  const ok = deriveErrors(
    { module: "reading", kind: "synonym", refId: 3, score: 100 },
    {},
    { synonym: { targetWord: "built", answerWord: "constructed", explanation: null } },
  );
  assert.deepEqual(ok.resolve, ["synonym:3"]);
});

test("reading choice miss records which option fooled the learner", () => {
  const r = deriveErrors(
    { module: "reading", kind: "choice", refId: 4, score: 0 },
    { picked: 2 },
    {
      choice: {
        original: "The match went ahead despite the rain.",
        options: JSON.stringify(["cancelled", "happened anyway", "moved"]),
        correct: 1,
      },
    },
  );
  assert.equal(r.entries[0].sig, "choice:4");
  assert.equal(r.entries[0].category, "reading");
  assert.match(r.entries[0].note ?? "", /You chose “moved”/);
});

test("listen & choose miss is a listening-comprehension error", () => {
  const r = deriveErrors(
    { module: "listening", kind: "listenchoice", refId: 2, score: 50 },
    { picked: 0, plays: 2 },
    {
      listenChoice: {
        title: "Remote work",
        audio: "Working from home saves commuting time.",
        options: JSON.stringify(["a", "b", "c"]),
        correct: 0,
      },
    },
  );
  assert.equal(r.entries[0].sig, "listenchoice:2");
  assert.equal(r.entries[0].category, "listening");
  assert.equal(r.entries[0].refId, 2);
});

test("shadowing self-check: level 1 logs, level 3 resolves", () => {
  const r = deriveErrors(
    { module: "speaking", kind: "shadowing", refId: 1, score: 50 },
    { assessment: { fluency: 1, grammar: 3 } },
  );
  assert.equal(r.entries.length, 1);
  assert.equal(r.entries[0].sig, "shadowing:fluency");
  assert.equal(r.entries[0].category, "fluency");
  assert.deepEqual(r.resolve, ["shadowing:grammar"]);
});

test("missing exercise data degrades gracefully", () => {
  for (const kind of ["errorfix", "synonym", "choice", "listenchoice"]) {
    const r = deriveErrors(
      { module: "writing", kind, refId: 99, score: 0 },
      {},
      {},
    );
    assert.equal(r.entries.length, 0, kind);
  }
});

test("mergeOccurrence reopens a resolved entry on recurrence", () => {
  const u = mergeOccurrence({
    sig: "copy:articles",
    category: "grammar",
    title: "Dropped articles",
    refId: 2,
    excerpt: "missed: “the”",
    note: "n",
  });
  assert.equal(u.resolved, false);
  assert.deepEqual(u.occurrences, { increment: 1 });
  assert.equal(u.refId, 2);
});
