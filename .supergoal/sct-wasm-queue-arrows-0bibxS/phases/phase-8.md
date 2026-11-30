SUPERGOAL_PHASE_START
Phase: 8 of 8 — Final verification and docs sync
Task: Polish & Harden: re-prove the whole baseline and make docs/coursework reflect the new architecture and metrics.
Type: brownfield, ui
Mandatory commands: npm run typecheck, npm test, npm run build, npm run test:e2e, python tests/e2e/axe_audit.spec.py, python tests/e2e/mobile-overflow.spec.py, python tests/e2e/a11y.spec.py, python tests/e2e/p1_features.spec.py, node scripts/perf-qr01.mjs, node scripts/perf-qr02.mjs, npm run stress:imports
Acceptance criteria: 7
Evidence required: every command's last lines + exit code, polish sub-pass paragraphs, grep evidence for docs, pdf text grep + page count, git diff --stat
Depends on phases: 1, 2, 3, 4, 5, 6, 7

## Why

Polish & Harden: re-prove the whole baseline and make docs/coursework reflect the new architecture and metrics.

## Deliverables

- `VERIFICATION_SUMMARY.md` — updated with all new metrics (tests count, e2e list, axe, overflow, QR-01, QR-02, engine bench, stress results, bundle sizes)
- `plans/CONTEXT_PRIMER_v7.md` — eval chain (+ `EVAL_MODE=wasm`, browser engine), queue architecture, remaining items updated
- `README.md` — local engine toggle, `EVAL_MODE=wasm` + `SCT_WASM_ENGINE=1`, queue, licence pointer
- `docs/SCT_Пояснювальна_записка.docx` + `.pdf` — architecture/metrics sections updated (queue, WASM engine, annotations, new numbers); sequence/deployment diagrams updated if they show waitUntil

## Work

- Run every verification command fresh (dev server up for E2E/perf): typecheck, npm test, build, test:e2e, axe_audit, mobile-overflow, a11y, p1_features, local_engine, board_annotations, perf-qr01, perf-qr02, bench:engine (can reuse Phase 4 result if engine unchanged — state so), stress:imports (normal run).
- Polish sub-passes with evidence: UX & copy (all new strings Ukrainian, no English leaks in new UI — grep), states (engine loading/error, queued/failed status), edges (invalid FEN to local engine, empty board annotations, game deleted while queued → job cascades), security (no secrets in client bundle, queue endpoints keep IDOR checks: status of another player's game still 404/403 — existing tests), a11y, perf (bundle sizes), diff review (`git diff --stat`, grep added lines for `console.log`, `debugger`, `TODO`/`FIXME` from this run).
- Docs: use the `docx` skill to edit the .docx (keep styles/TOC; update architecture section, eval chain, queue sequence, test counts, metrics table; add screenshots of local engine toggle and board arrows if a screenshot section exists), then regenerate the .pdf with the same tool chain used previously (Word COM via PowerShell or LibreOffice — check which is installed) and verify page count and that the TOC was refreshed.
- If any diagram in `docs/images/` depicts `waitUntil` for analysis, regenerate it with the queue (same tool used originally) and re-embed.

## Acceptance criteria (all must pass — verify each in transcript)

- Fresh run: `npm run typecheck` exit 0; `npm test` 0 failures with total >= 115 + all tests added in phases 1–7 (print count); `npm run build` exit 0; `npm run test:e2e` exit 0.
- `axe_audit.spec.py` 0 critical/serious; `mobile-overflow.spec.py` overflow=0; `a11y.spec.py`, `p1_features.spec.py`, `local_engine.spec.py`, `board_annotations.spec.py` all exit 0.
- `perf-qr01.mjs` within_5s true (print ms); `perf-qr02.mjs` p95 <= 3000 ms (print p50/p95).
- Diff hygiene: grep of lines added since baseline (`repo-state.sh added-lines`) finds 0 `console.log`/`debugger` in `src/` and 0 new `TODO`/`FIXME`.
- `VERIFICATION_SUMMARY.md`, `plans/CONTEXT_PRIMER_v7.md` and `README.md` each contain the new test count, the bench match %, the stress result and the words `EVAL_MODE=wasm` and `analysis_job` (grep evidence).
- `.docx` and `.pdf` modified times are newer than the run start; extracting text from the .pdf shows `analysis_job` (or the Ukrainian queue description) and `WebAssembly`/`WASM`, plus the new test count; page count printed.
- Final `git status --short` and `git diff --stat` printed; no commits made (`git log -1` still `b2dda2e` unless the user asked).

## Mandatory commands (run each, surface last ~10 lines + exit code)

- npm run typecheck
- npm test
- npm run build
- npm run test:e2e
- python tests/e2e/axe_audit.spec.py
- python tests/e2e/mobile-overflow.spec.py
- python tests/e2e/a11y.spec.py
- python tests/e2e/p1_features.spec.py
- node scripts/perf-qr01.mjs
- node scripts/perf-qr02.mjs
- npm run stress:imports

## Evidence required in transcript

- every command's last lines + exit code
- polish sub-pass paragraphs
- grep evidence for docs
- pdf text grep + page count
- git diff --stat

## Notes

Do not commit. Leave the dev server stopped at the end.

## Global rules (apply to every phase)

- NEVER run `git reset`, `git checkout`, `git stash`, `git clean`. No commits unless the user asks. The worktree is the deliverable.
- No paid dependencies/services. The `stockfish` npm package (GPL-3) is allowed ONLY as a separate, unmodified asset with notice (user decision 2026-11-30).
- All user-facing copy is Ukrainian. Code identifiers and comments may be English.
- `EVAL_MODE=static` must stay deterministic; `EvalResult.source` union stays exactly `'lichess' | 'stockfish' | 'minimax'`.
- Keep the baseline green after every phase: `npm run typecheck` = 0, `npm test` all pass (count >= 115 and never lower than the previous phase), `npm run build` OK.
- E2E runs need the dev server on `http://127.0.0.1:5184` (`npm run dev`, run in background; stop it when done). Python Playwright specs live in `tests/e2e/`.
- Read `.agents/skills/chess/SKILL.md` invariants before touching chess logic (UCI format, FEN normalization, correct_move never leaked, IDOR checks).
- Run long commands (dev server, benchmarks, stress) in the background and wait on them; never poll with sleep loops longer than needed.

---

The agent will, during execution, print SUPERGOAL_PHASE_START (above),
do the work, then print SUPERGOAL_PHASE_VERIFY, MEMORY_SAVED, and
SUPERGOAL_PHASE_DONE in order. On failure, the agent follows the
3-strike recovery protocol in .supergoal/sct-wasm-queue-arrows-0bibxS/PROTOCOL.md without further
instruction needed here.
