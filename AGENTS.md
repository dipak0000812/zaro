# Agent rules (read before EVERY task)

Project: Zaro, a voice-first udhaar ledger for Indian shopkeepers. Next.js 14, TypeScript, Vitest, Zod.
Hackathon deadline: 30 Nov, 11:59 pm. The repo must stay green and runnable at all times.

## Golden rules
1. Baseline is green: `npm test` (193 tests), `npm run typecheck`, `npm run build`. After EVERY task run all three. If anything fails, fix it or run `git checkout -- .`. Never leave the repo red.
2. One task per session. Do only what the task says. No refactors, renames, reformatting sweeps or "improvements".
3. Do NOT edit `src/core/**`, `src/adapters/kirana/**`, `src/session/**`, `src/server/**` or anything in `tests/` unless the task names that exact file. Never delete, skip or weaken a test to make it pass.
4. No new dependencies and no version bumps unless the task says so. Never hand-edit `package-lock.json`.
5. Never commit secrets. Only `.env.example` (placeholders) may be committed.
6. The app MUST start with `docker compose up --build` with no `.env` and no API keys, and show the main page. Features that need a key degrade silently (the deterministic parser already covers all samples).
7. Do not add claims that are not true or tested: no invented statistics, customers, logos or testimonials.
8. Do not touch `public/photos/**` or `public/brand/**` unless the task says so.
9. Finish every task by printing `git diff --stat` and the output of the three commands in rule 1. If you are unsure about anything, STOP and ask instead of guessing.

## Commands
- `npm ci` install · `npm test` · `npm run typecheck` · `npm run build` · `npm run dev`
- `docker compose up --build` then open http://localhost:3000

## Architecture in one paragraph
`src/core` is the domain-free engine (normalise Devanagari/Hinglish, number words, self-corrections, confidence gate, state machine). `src/adapters/kirana` holds the udhaar domain: schema, lexicon, extractor, ledger reducer, receipt, LLM number-grounding. `src/session` is the pure session reducer (commit, confirm, patch, undo). `src/server` calls the optional LLM and always falls back to the deterministic parser. `src/app` is the Next.js UI: `/`, `/api/parse`, `/pay`. Voice input uses the browser Web Speech API (Chrome/Edge) with typed and sample-chip fallbacks.
