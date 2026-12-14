import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mergeSynonyms,
  parseSynonyms,
  reviewOrder,
  reviewStats,
  wordKey,
  type WordRow,
} from "@/lib/vocab";

// Pure helpers for the vocabulary library: dedupe keys, synonym merging,
// flashcard ordering and library stats.

test("wordKey trims and lowercases for dedupe", () => {
  assert.equal(wordKey("  Alleviate "), "alleviate");
  assert.equal(wordKey("carbon"), "carbon");
});

test("parseSynonyms tolerates missing and malformed JSON", () => {
  assert.deepEqual(parseSynonyms(null), []);
  assert.deepEqual(parseSynonyms("not json"), []);
  assert.deepEqual(parseSynonyms('["a", 1, "b", " "]'), ["a", "b"]);
});

test("mergeSynonyms unions without case-duplicates", () => {
  assert.deepEqual(mergeSynonyms(["delay"], ["postpone", "Delay", "hold off"]), [
    "delay",
    "postpone",
    "hold off",
  ]);
});

const NOW = Date.now();

function word(over: Partial<WordRow>): WordRow {
  return {
    id: 1,
    key: "w",
    word: "w",
    meaning: null,
    example: null,
    note: null,
    synonyms: "[]",
    folderId: null,
    sourceKind: null,
    sourceRefId: null,
    reviews: 0,
    lastResult: null,
    lastSeenAt: null,
    createdAt: new Date(NOW),
    ...over,
  };
}

test("reviewOrder fronts unreviewed, then weak, then oldest", () => {
  const fresh = word({ id: 1, key: "fresh", createdAt: new Date(NOW - 1000) });
  const weak = word({
    id: 2,
    key: "weak",
    reviews: 3,
    lastResult: 1,
    lastSeenAt: new Date(NOW - 9000),
  });
  const staleKnown = word({
    id: 3,
    key: "known",
    reviews: 2,
    lastResult: 3,
    lastSeenAt: new Date(NOW - 8000),
  });
  const recentKnown = word({
    id: 4,
    key: "known2",
    reviews: 1,
    lastResult: 3,
    lastSeenAt: new Date(NOW - 100),
  });
  const order = reviewOrder([recentKnown, staleKnown, weak, fresh]).map(
    (w) => w.key,
  );
  assert.deepEqual(order, ["fresh", "weak", "known", "known2"]);
});

test("reviewStats buckets by folder and review state", () => {
  const s = reviewStats([
    word({ folderId: 2 }),
    word({ reviews: 2, lastResult: 1 }),
    word({ reviews: 5, lastResult: 3 }),
  ]);
  assert.deepEqual(s, {
    total: 3,
    unfiled: 2,
    neverReviewed: 1,
    weak: 1,
    known: 1,
  });
});
