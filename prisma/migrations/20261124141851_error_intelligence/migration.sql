-- Error Intelligence v1
-- Turns the flat ErrorEntry log (one row per catch) into deduplicated,
-- recurring-error entries with occurrence history and review state.
-- Written by hand on top of the generated diff so existing notebook rows
-- are preserved and merged instead of dropped.

-- CreateTable
CREATE TABLE "ErrorOccurrence" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "entryId" INTEGER NOT NULL,
    "attemptId" INTEGER,
    "excerpt" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ErrorOccurrence_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ErrorEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ErrorOccurrence_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ErrorEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sig" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "refId" INTEGER,
    "excerpt" TEXT,
    "note" TEXT,
    "occurrences" INTEGER NOT NULL DEFAULT 1,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "reviewedAt" DATETIME,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Copy every legacy row. `kind`/`refId` are recovered from the old
-- "kind:refId" `source` string; `sig` starts unique ("legacy:<id>") and is
-- rewritten to the new signature scheme below; `title` is backfilled from
-- the old category label afterwards.
INSERT INTO "new_ErrorEntry" ("id", "sig", "category", "title", "module", "kind", "refId", "excerpt", "note", "occurrences", "resolved", "reviewedAt", "lastSeenAt", "createdAt")
SELECT
    "id",
    'legacy:' || "id",
    "category",
    '',
    "module",
    CASE WHEN "source" LIKE '%:%' THEN substr("source", 1, instr("source", ':') - 1) ELSE 'unknown' END,
    CASE WHEN "source" LIKE '%:%' THEN CAST(substr("source", instr("source", ':') + 1) AS INTEGER) END,
    "excerpt",
    "note",
    1,
    "resolved",
    NULL,
    "createdAt",
    "createdAt"
FROM "ErrorEntry";

DROP TABLE "ErrorEntry";
ALTER TABLE "new_ErrorEntry" RENAME TO "ErrorEntry";

-- Backfill: provisional sig → the dedupe signature the new logger uses.
-- (uses the *old* category values, remapped in a later step)
UPDATE "ErrorEntry" SET "sig" = CASE
    WHEN "kind" = 'errorfix' AND "refId" IS NOT NULL THEN 'errorfix:' || "refId"
    WHEN "category" = 'unchanged wording' THEN 'paraphrase:unchanged-wording'
    WHEN "category" = 'articles' THEN "kind" || ':articles'
    WHEN "category" = 'prepositions' THEN "kind" || ':prepositions'
    WHEN "category" = 'missed words' AND "kind" = 'dictation' AND "refId" IS NOT NULL THEN 'dictation:' || "refId" || ':missed-words'
    WHEN "category" LIKE 'speaking:%' THEN 'shadowing:' || trim(substr("category", 10))
    ELSE "sig"
END;

-- Backfill: title from the old free-text category.
UPDATE "ErrorEntry" SET "title" = CASE
    WHEN "category" = 'unchanged wording' THEN 'Too close to the original'
    WHEN "category" = 'missed words' THEN 'Missed words in dictation'
    WHEN "category" LIKE 'speaking:%' THEN upper(substr(trim(substr("category", 10)), 1, 1)) || substr(trim(substr("category", 10)), 2) || ' — self-check'
    ELSE upper(substr("category", 1, 1)) || substr("category", 2)
END;

-- Backfill: old labels → the new category taxonomy.
UPDATE "ErrorEntry" SET "category" = CASE "category"
    WHEN 'articles' THEN 'grammar'
    WHEN 'prepositions' THEN 'grammar'
    WHEN 'missed words' THEN 'listening'
    WHEN 'unchanged wording' THEN 'paraphrasing'
    WHEN 'speaking: fluency' THEN 'fluency'
    WHEN 'speaking: pronunciation' THEN 'pronunciation'
    WHEN 'speaking: lexical' THEN 'vocabulary'
    WHEN 'speaking: grammar' THEN 'grammar'
    WHEN 'word repetition' THEN 'vocabulary'
    WHEN 'basic vocabulary' THEN 'vocabulary'
    WHEN 'simple sentence chains' THEN 'sentence-structure'
    WHEN 'overgeneralisation' THEN 'coherence'
    ELSE 'grammar'
END;

-- Merge rows that now share a sig: keep the earliest row per sig, roll the
-- others up into its occurrence count and append each merged row to the
-- occurrence history (attemptId is unknown for legacy rows → NULL).
UPDATE "ErrorEntry" SET
    "occurrences" = (SELECT COUNT(*) FROM "ErrorEntry" e2 WHERE e2."sig" = "ErrorEntry"."sig"),
    "lastSeenAt" = (SELECT MAX("createdAt") FROM "ErrorEntry" e3 WHERE e3."sig" = "ErrorEntry"."sig");
INSERT INTO "ErrorOccurrence" ("entryId", "attemptId", "excerpt", "createdAt")
SELECT
    (SELECT MIN(e4."id") FROM "ErrorEntry" e4 WHERE e4."sig" = e."sig"),
    NULL,
    e."excerpt",
    e."createdAt"
FROM "ErrorEntry" e;
DELETE FROM "ErrorEntry" WHERE "id" NOT IN (SELECT MIN("id") FROM "ErrorEntry" GROUP BY "sig");

CREATE UNIQUE INDEX "ErrorEntry_sig_key" ON "ErrorEntry"("sig");
CREATE INDEX "ErrorEntry_category_resolved_lastSeenAt_idx" ON "ErrorEntry"("category", "resolved", "lastSeenAt");
CREATE INDEX "ErrorEntry_module_lastSeenAt_idx" ON "ErrorEntry"("module", "lastSeenAt");
CREATE INDEX "ErrorEntry_lastSeenAt_idx" ON "ErrorEntry"("lastSeenAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ErrorOccurrence_entryId_createdAt_idx" ON "ErrorOccurrence"("entryId", "createdAt");

-- CreateIndex
CREATE INDEX "ErrorOccurrence_attemptId_idx" ON "ErrorOccurrence"("attemptId");
