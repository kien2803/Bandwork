import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyseErrors,
  entryStatus,
  insightSentence,
  recommendNext,
  type EntryRow,
} from "@/lib/insights";

// Aggregation, recurrence detection, review status and recommendations —
// all pure over EntryRow-shaped fixtures.

const NOW = Date.now();
const DAY = 86400000;

function entry(over: Partial<EntryRow> & { sig: string }): EntryRow {
  return {
    id: 1,
    category: "grammar",
    title: "Dropped articles",
    module: "writing",
    kind: "copy",
    refId: 1,
    excerpt: null,
    note: null,
    occurrences: 1,
    resolved: false,
    reviewedAt: null,
    lastSeenAt: new Date(NOW),
    createdAt: new Date(NOW - 10 * DAY),
    events: [{ createdAt: new Date(NOW) }],
    ...over,
  };
}

test("entryStatus: resolved > reviewed > open", () => {
  assert.equal(entryStatus({ resolved: false, reviewedAt: null }), "open");
  assert.equal(
    entryStatus({ resolved: false, reviewedAt: new Date() }),
    "reviewed",
  );
  assert.equal(
    entryStatus({ resolved: true, reviewedAt: new Date() }),
    "resolved",
  );
});

test("analyseErrors totals, status buckets and occurrence sums", () => {
  const entries = [
    entry({ sig: "a", occurrences: 3 }),
    entry({ sig: "b", occurrences: 2, resolved: true }),
    entry({ sig: "c", occurrences: 1, reviewedAt: new Date() }),
  ];
  const a = analyseErrors(entries, {});
  assert.equal(a.totalEntries, 3);
  assert.equal(a.totalOccurrences, 6);
  assert.equal(a.open, 1);
  assert.equal(a.resolved, 1);
  assert.equal(a.reviewed, 1);
});

test("weekly buckets count occurrences, not just entries", () => {
  const e = entry({
    sig: "a",
    occurrences: 4,
    events: [
      { createdAt: new Date(NOW - DAY) }, // this week
      { createdAt: new Date(NOW - 2 * DAY) }, // this week
      { createdAt: new Date(NOW - 8 * DAY) }, // last week
      { createdAt: new Date(NOW - 30 * DAY) }, // older
    ],
  });
  const a = analyseErrors([e], {}, NOW);
  assert.equal(a.thisWeek, 2);
  assert.equal(a.lastWeek, 1);
  assert.equal(a.categories[0].trend, "rising"); // 2 vs 1
});

test("categories group by taxonomy key and keep an honest denominator", () => {
  const entries = [
    entry({ sig: "copy:articles", kind: "copy", occurrences: 3 }),
    entry({ sig: "d:art", kind: "dictation", module: "listening", occurrences: 2 }),
    entry({ sig: "syn:1", kind: "synonym", module: "reading", category: "vocabulary", occurrences: 1 }),
  ];
  const a = analyseErrors(entries, { copy: 5, dictation: 3, synonym: 8 }, NOW);
  const grammar = a.categories.find((c) => c.category === "grammar");
  assert.equal(grammar?.occurrences, 5);
  assert.equal(grammar?.drills, 8); // copy 5 + dictation 3
  const vocab = a.categories.find((c) => c.category === "vocabulary");
  assert.equal(vocab?.drills, 8); // synonym 8
});

test("repeated surfaces only entries seen more than once, sorted", () => {
  const entries = [
    entry({ sig: "once", occurrences: 1 }),
    entry({ sig: "twice", occurrences: 2 }),
    entry({ sig: "five", occurrences: 5 }),
  ];
  const a = analyseErrors(entries, {}, NOW);
  assert.deepEqual(
    a.repeated.map((e) => e.sig),
    ["five", "twice"],
  );
});

test("priority excludes resolved entries and ranks by frequency", () => {
  const entries = [
    entry({ sig: "solved", occurrences: 9, resolved: true }),
    entry({ sig: "hot", occurrences: 4 }),
    entry({ sig: "warm", occurrences: 1 }),
  ];
  const a = analyseErrors(entries, {}, NOW);
  assert.deepEqual(
    a.priority.map((e) => e.sig),
    ["hot", "warm"],
  );
  assert.equal(a.hotspotModule?.module, "writing");
  assert.equal(a.hotspotModule?.open, 5);
});

test("recommendations link priority entries to real exercise URLs", () => {
  const entries = [
    entry({ sig: "errorfix:4", kind: "errorfix", refId: 4, occurrences: 3 }),
    entry({
      sig: "synonym:2",
      kind: "synonym",
      module: "reading",
      refId: 2,
      category: "vocabulary",
      title: "“limit” ↔ “curb”",
      occurrences: 2,
    }),
  ];
  const a = analyseErrors(entries, {}, NOW);
  const recs = recommendNext(a, null);
  assert.equal(recs.length, 2);
  assert.equal(recs[0].href, "/writing/mistakes/4");
  assert.equal(recs[1].href, "/reading/synonym/2");
  assert.ok(recs.every((r) => r.why.length > 0 && r.action.length > 0));
});

test("with no history, recommendNext falls back to a real exercise", () => {
  const a = analyseErrors([], {}, NOW);
  const recs = recommendNext(a, {
    href: "/listening/dictation/1",
    label: "Health",
    module: "listening",
  });
  assert.equal(recs.length, 1);
  assert.equal(recs[0].href, "/listening/dictation/1");
  assert.match(recs[0].why, /no errors recorded yet/i);
});

test("all-resolved history still recommends the fallback drill", () => {
  const a = analyseErrors(
    [entry({ sig: "a", resolved: true })],
    {},
    NOW,
  );
  const recs = recommendNext(a, {
    href: "/writing/copy/2",
    label: "Public transport vs new roads",
    module: "writing",
  });
  assert.equal(recs.length, 1);
  assert.match(recs[0].why, /resolved/i);
});

test("insightSentence is null without data and honest with data", () => {
  assert.equal(insightSentence(analyseErrors([], {})), null);
  const a = analyseErrors(
    [
      entry({ sig: "a", occurrences: 4 }),
      entry({ sig: "b", category: "listening", module: "listening", kind: "dictation", occurrences: 2 }),
    ],
    {},
    NOW,
  );
  const s = insightSentence(a);
  assert.match(s ?? "", /Grammar is your most frequently recorded weakness/);
  assert.match(s ?? "", /4 occurrences/);
});
