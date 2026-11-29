# PROTOCOL — Supergoal Execution Loop

Run Root: `.supergoal/sct-p0-p1-2026-11-24-a1`
Baseline ref: `61d6d1e`

## Hard constraints
- Do **not** run `git reset`, `git checkout -- .`, `git restore`, or any destructive git command.
- The uncommitted modular refactor is the current source of truth.
- Do not trust `CODE_QUALITY_REVIEW.md`, `.supergoal/sct-mvp/STATE.md`, `docs/UI_UX_AUDIT.md` as current state.
- Do not delete `.wrangler` without explicit user confirmation.
- Code changes only after the user confirms "Start now" in Stage 6.
- Respond to the user in Ukrainian.

## Loop
1. Read `.supergoal/sct-p0-p1-2026-11-24-a1/STATE.md` → get Current phase N.
2. Read `.supergoal/sct-p0-p1-2026-11-24-a1/phases/phase-N.md`.
3. Print `SUPERGOAL_PHASE_START` with phase number, name, task, mandatory commands, criteria count, dependencies.
4. Do the work described in the phase spec. Prefer test-first where practical.
5. Run the mandatory commands. Capture exit codes and last ~10 lines.
6. Verify every acceptance criterion. Print `SUPERGOAL_PHASE_VERIFY` with `pass|fail` per criterion and engineering checks.
7. Cleanliness checks:
   - `git status --short` — no unexpected files.
   - `git diff` — no debug `console.log`, `TODO`, `FIXME`, dead imports, commented-out code.
   - No secrets or fake token hashes.
   - No destructive git commands in history.
8. Memory writeback: if `MEM_DIR` exists and something non-obvious was learned, write a memory file and print `MEMORY_SAVED: <name>`; otherwise `MEMORY_SAVED: none`.
9. Print `SUPERGOAL_PHASE_DONE`.
10. Update `STATE.md`: mark phase N done, set Current phase = N+1, append a notable event.
11. If a new user message arrived, pause and address it at the phase boundary.
12. Repeat until Phase 9 is done.
13. Run the Final Audit (below). Only after `AUDIT_COMPLETE`, print `SUPERGOAL_RUN_COMPLETE`.

## Failure recovery (3-strike)
- **Strike 1:** print `FAILURE_PROBE` (what failed, what was tried, root-cause hypothesis); append to STATE failure log; auto-retry the same phase once with the probe as feedback.
- **Strike 2:** print `FAILURE_ESCALATE`; write a focused fix spec `phases/phase-N.fix.md` (only the failing criterion, no scope creep); execute inline; on success re-run the original VERIFY.
- **Strike 3:** print `FAILURE_HANDOFF` with failing criterion, probe history, three things tried, suggested next move; set STATE `Status: BLOCKED`; stop.
- Never claim success without command output evidence.

## Final audit
1. Print `AUDIT_START` with round, phase count, criteria count, deduplicated mandatory commands.
2. Re-read `ROADMAP.md`; pull every phase's acceptance criteria fresh. Do not trust prior VERIFY summaries.
3. Phase completeness: every phase 1..9 has a `SUPERGOAL_PHASE_DONE` block.
4. Re-run aggregated mandatory commands once each: `npm run typecheck`, `npm test`, `npm run test:api`, `npm run test:e2e`, `npm run build`, plus `node scripts/perf-qr01.mjs 87`. Surface exit codes and last ~10 lines.
5. Spot-check verifiable criteria: files, exports, config keys, grep for forbidden patterns, API responses, DB rows.
6. Deliverable check: for each `Deliverables:` bullet that names a file/glob, verify it exists in the complete working tree (committed + staged + unstaged + untracked). Use `git status --short` and `Test-Path`/`Get-ChildItem`.
7. Print `AUDIT_VERIFY` with per-phase status, command exit codes, criteria `pass|fail|trust-prior-verify`, and deliverables `present|missing`.
8. If gaps: print `AUDIT_GAPS`; write `phases/audit-fix-<round>.md` targeting only the gaps; execute inline; loop. Cap 3 rounds; on round 3 failure print `AUDIT_HANDOFF`, set STATE `BLOCKED`, stop.
9. If clean: compute audit coverage = re-verified / (re-verified + trust-prior). Print `AUDIT_COMPLETE` with phases verified, commands clean, criteria counts, deliverables counts, coverage %. If trust-prior > 30%, prepend the honesty banner.
10. Print `SUPERGOAL_RUN_COMPLETE` with a 5-line summary.

## Phase boundaries
- A phase is done only after `SUPERGOAL_PHASE_VERIFY` shows all criteria `pass` and `SUPERGOAL_PHASE_DONE` is printed.
- If a mandatory command fails, do not advance; use the 3-strike protocol.
- If the user interrupts, pause at the next phase boundary and address the message before continuing.

## Test isolation
- `npm run test:api` must use a separate D1 state dir (`.wrangler/api-test-state`) and a separate port (5185), and must kill the server on exit.
- `npm run test:e2e` must use `.wrangler/e2e-state` and port 5186, and must kill the server on exit.
- Both runners may delete only their own state dirs before a run. Never run destructive SQL against `.wrangler/state/v3/d1/...` (the user's DB).
