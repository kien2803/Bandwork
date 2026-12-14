-- CreateTable
CREATE TABLE "VocabFolder" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "topic" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "VocabWord" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "key" TEXT NOT NULL,
    "word" TEXT NOT NULL,
    "meaning" TEXT,
    "example" TEXT,
    "note" TEXT,
    "synonyms" TEXT NOT NULL DEFAULT '[]',
    "folderId" INTEGER,
    "sourceKind" TEXT,
    "sourceRefId" INTEGER,
    "reviews" INTEGER NOT NULL DEFAULT 0,
    "lastResult" INTEGER,
    "lastSeenAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VocabWord_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "VocabFolder" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "VocabWord_key_key" ON "VocabWord"("key");

-- CreateIndex
CREATE INDEX "VocabWord_folderId_idx" ON "VocabWord"("folderId");

-- CreateIndex
CREATE INDEX "VocabWord_lastSeenAt_idx" ON "VocabWord"("lastSeenAt");
