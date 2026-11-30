# THINKING — SCT WASM engine / durable queue / annotations

## Goals
Offline deep engine (browser Web Worker, opt-in in-Worker), measurable strength (>=90% @ d12 on 100 CC0 Lichess puzzles), durable analysis queue (0 stuck at 50 parallel imports, survives restart), Lichess-style board annotations — all while keeping 115+ tests, E2E, axe=0, overflow=0, QR-01/02 green.

## Constraints
No git reset/checkout, no commits, no paid deps, Ukrainian UI. Stockfish GPL-3 → separate unmodified asset + notice. Workers free plan (~10 ms CPU, 3 MB gz) → in-Worker engine opt-in/dev only behind build flag; default build must be byte-for-byte-ish unchanged (±2%). freebuff deploy uploads only index.js → no extra chunks in default build; cron may not run → queue must self-heal via status-poll sweep.

## Risks
1. Emscripten glue in workerd (Phase 3) — isolate, shim, honest handoff.
2. SQLite CHECK rebuild of `game` (Phase 5) — idempotent 12-step, FK check test.
3. Lichess API availability for fixture (Phase 4) — sequential, cached fixture, no fabrication.
Also: rate limiter vs 50 parallel imports (Phase 6) — sessions + Retry-After, never disable limiter.

## Dependencies
P1 → P2, P3, P4. P5 → P6. P7 independent. P8 after all. Executed strictly sequentially 1..8 per user ("one at a time").

## Open questions (assumed)
See ROADMAP Assumptions.

## Memory hits applied
None — project memory directory empty. Prior run STATE files used as context (QR-01 history, superseded runs).

## Tools/skills relied on
`chess` project skill (invariants), `docx` + `pdf` skills (Phase 8), `webapp-testing`/`playwright-best-practices` for E2E, Python Playwright already installed.

## Best practices applied
Exactly-one-winner claim via conditional UPDATE … RETURNING; lease + max_attempts retries; idempotent consumer; feature flag + dead-code elimination for heavy optional module; lazy Web Worker with terminate; pointer-events:none aria-hidden SVG overlay.
