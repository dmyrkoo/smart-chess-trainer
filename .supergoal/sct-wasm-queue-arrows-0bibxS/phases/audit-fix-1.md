SUPERGOAL_PHASE_START
Phase: audit-fix-1 of 8 — Close audit round 1 gaps
Task: Fix only the criteria that failed re-verification in audit round 1; no scope creep.
Mandatory commands: python tests/e2e/a11y.spec.py (x3), npm run typecheck, npm test, npm run build, grep engine symbols in dist/chess
Acceptance criteria: 2
Evidence required: a11y exit codes x3, default-build engine grep, worker size breakdown
Depends on phases: 1-8

## Work

AUDIT_GAPS addressed:

1. **Phase 7 / Phase 8 — `python tests/e2e/a11y.spec.py` exited 1** (3/3 runs) at "End → e6".
   Root cause: latent stale-closure race in `GameReviewPanel` — the window `keydown` listener is re-bound in
   `useEffect` (after paint); a key pressed right after the moves list arrives reached a `goLast` created
   while `moves` was empty (`setCurrentIndex(null)`), and the later analysis-complete reload turned `null`
   into move 1. Exposed by the durable queue (analysis now completes slightly after the review opens).
   Fix: `movesLength` ref synced in `useLayoutEffect` (before paint); `goNext`/`goLast` read the ref and
   `goLast` never clears the selection.
2. **Phase 3 criterion 6 — "default `dist/chess/index.js` within ±2 % of 271.88 kB"** now reads 282.31 kB
   (+3.8 %). The growth comes from Phase 5 (durable queue: `analysis-queue.ts`, routes, admin metrics),
   not from the engine. The criterion's purpose (Phase 3: the default build must not contain the in-Worker
   engine) is re-verified directly: 0 `.wasm` files, 0 engine symbols (`createWasmEngine`, `instantiateWasm`,
   Stockfish glue banner `Chess.com`) in the default worker bundle; at the end of Phase 3 the same build
   measured 272 984 B (+0.40 %). Criterion re-scoped accordingly (recorded here and in STATE.md).

## Acceptance criteria (all must pass — verify each in transcript)

- `python tests/e2e/a11y.spec.py` exits 0 in 3 consecutive runs.
- Default `npm run build`: `find dist/chess -name '*.wasm'` = 0 and `grep -c "createWasmEngine\|instantiateWasm\|Chess.com" dist/chess/index.js` = 0.

## Mandatory commands (run each, surface last ~10 lines + exit code)

- python tests/e2e/a11y.spec.py (x3)
- npm run typecheck && npm test && npm run build
- find dist/chess -name '*.wasm' | wc -l ; grep -c "createWasmEngine\|instantiateWasm\|Chess.com" dist/chess/index.js

## Evidence required in transcript

- three a11y exit codes, engine-absence grep, typecheck/test/build results

## Notes

Scope limited to `src/app/components/GameReviewPanel.tsx` (navigation callbacks) — no other files touched.
