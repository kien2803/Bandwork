# Bandwork — project notes

IELTS practice MVP (band 5.5 → 7.0). Next.js 15 App Router + Prisma/SQLite +
Tailwind v4. Single implicit user, no auth.

## Direction constraints

- **No AI integration for now.** All feedback must stay heuristic/local —
  no LLM grading, no speech-to-text, no AI content generation. Improve the
  existing heuristics (diff.ts, paraphrase-check.ts, errors.ts) instead.
- Audio is Web Speech API `speak()` as a placeholder; real audio files
  (public/audio + audioUrl field) are the planned replacement, not AI TTS.

## Setup gotchas

- `DATABASE_URL` is not committed (`.env*` gitignored, no `.env.example`).
  Create `.env` with `DATABASE_URL="file:./dev.db"` before `npm run db:migrate`.
- Prisma client may not generate on install (postinstall blocked) —
  run `npx prisma generate` manually if `@/lib/db` fails to resolve.

## Verify

- `npm test` — tsx --test over `src/lib/*.test.ts` (pure-logic unit tests)
- `npm run lint` — eslint
- `npx tsc --noEmit` — typecheck
- `npm run db:seed` — resets content AND attempts/notebook data
