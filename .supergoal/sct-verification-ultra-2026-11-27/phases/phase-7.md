SUPERGOAL_PHASE_START
Phase: 7 of 9 — Performance & resilience
Task: Re-prove QR-01/QR-02 budgets, size boundaries, cache reuse, failure fallback, and concurrency behavior.
Mandatory commands: npm run typecheck; npm test; npm run build
Acceptance criteria: 6
Evidence required: QR-01/QR-02 JSON, boundary statuses, cache-reuse proof, concurrency summary, failure-mode note
Depends on phases: 2

## Why

A fast import response is worthless if analysis never completes, the 10 MB boundary returns HTML, or a second game re-evaluates everything. This phase re-measures the real behavior.

## Deliverables

- `evidence/phase-7/qr01.json`, `qr02.json`.
- `evidence/phase-7/boundaries.md` — 10 MB−1 / 10 MB / above statuses and content types.
- `evidence/phase-7/cache-reuse.md` — before/after `evaluated_at`/`source`.
- `evidence/phase-7/concurrency.md` — N imports, completion times, stuck count.
- `evidence/phase-7/failure-modes.md` — Lichess timeout/429/5xx behavior.

## Work

1. Run `node scripts/perf-qr01.mjs`; assert response ≤ 5 000 ms, final `complete`, 88/88 positions.
2. Run `node scripts/perf-qr02.mjs`; assert median and max ≤ 3 000 ms.
3. Exercise the 10 MB boundary through the API test suite; record status and `Content-Type`.
4. Prove cache reuse: import a second game that shares the start position; assert `evaluated_at` and `source` are unchanged for the cached row.
5. Prove the Lichess failure path: force the Lichess call to throw/timeout in a unit test and assert minimax fallback; if the game cannot complete, it must become `failed` with partial data, never a 500 or an infinite `analyzing` state.
6. Concurrency smoke: import 5 small games in parallel; poll to terminal status; record completion times and any stuck games.
7. Document list-size limits and the absence of pagination as a known scale gap if still true.

## Acceptance criteria

1. QR-01 response ≤ 5 000 ms, final `complete`, 88/88 positions, puzzle_count > 0.
2. QR-02 median and max ≤ 3 000 ms.
3. 10 MB−1 is accepted; exactly 10 MB and above return JSON 413, not HTML/500.
4. A second import reuses cached evaluations and keeps the original `evaluated_at`/`source`.
5. A forced Lichess failure test proves minimax fallback or a structured `failed` state; no 500 and no infinite spinner.
6. Five parallel imports all reach `complete`/`failed` within 60 s; stuck count is 0; scale limits are documented.

## Test plan

- Reuse `scripts/perf-qr01.mjs` and `scripts/perf-qr02.mjs`.
- Boundary and cache-reuse assertions live in `tests/api.test.ts`.
- For concurrency, use a small Node script or a shell loop against the dev server; poll `/api/games/:id/status`.
- For failure fallback, add a unit test that stubs `globalThis.fetch` to reject/timeout for the Lichess URL and asserts the minimax result/source; restore `fetch` in `finally`.

## Out of scope

- Implementing pagination, TTL, rate limiting, or Cloudflare Queues.
- Load testing beyond 5 concurrent imports.

## Evidence

Print the two JSON results, the boundary table, the cache before/after, the concurrency table, and the failure-mode conclusion.
