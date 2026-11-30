# SCT Audit & Diagrams — Process Log

This is the running log requested by the user: every phase, command, evidence path, decision, discrepancy, and handoff note. It is written so a supermodel can resume without re-reading the whole chat.

---

## 2026-11-30 23:55 +02:00 — Phase 0 started

**User instruction:** execute `docs/SUPERGOAL_AUDIT_AND_DIAGRAMS.md` and log the entire process for supermodel handoff.

**Environment**
- Windows, PowerShell (`pwsh`)
- Node v26.3.1, npm 11.16.0
- Python 3.12.6 (Word COM must use `py -3.11`)
- Git 2.49.0.windows.1
- Renderers available: none of `dot`, `mmdc`, `pandoc` on PATH.
- Dev server: `127.0.0.1:5184` was already listening (PID 21276) during baseline.

**Run artifacts**
- `.supergoal/sct-audit-diagrams-20261130/STATE.md`
- `.supergoal/sct-audit-diagrams-20261130/ROADMAP.md`
- `.supergoal/sct-audit-diagrams-20261130/LOG.md` (this file)
- `.supergoal/sct-audit-diagrams-20261130/evidence/`

**Initial git snapshot**
- Branch `main`, tracking `origin/main`, HEAD `b2dda2e`.
- Working tree is dirty with staged, unstaged and untracked files.
- Staged examples: `.supergoal/sct-wasm-queue-arrows-0bibxS/*`, `VERIFICATION_SUMMARY.md`, `docs/SUPERGOAL_AUDIT_AND_DIAGRAMS.md`, `docs/bench/*`, `tests/fixtures/lichess-bench-100.json`.
- Unstaged examples: `.gitignore`, `README.md`, report `.docx/.pdf`, `plans/CONTEXT_PRIMER_v7.md`, many `src/*`, `tests/api.test.ts`, `vite.config.ts`, `wrangler.jsonc`.
- Untracked examples: `THIRD_PARTY_NOTICES.md`, `docs/backup/`, `package-lock.json`, `scripts/bench-engine.mjs`, `src/worker/engine/`, `src/worker/queue/`, several tests.
- No commit will be made without an explicit user request and green baseline.

**Baseline commands already run (logs copied to evidence):**
- `npm run typecheck` — exit 0.
- `npm test` — 147/147, 42 suites, 0 fail.
- `npm run build` — exit 0; worker 282.31 kB; client JS 352.30 kB; CSS 47.40 kB.
- `npm run test:e2e` — 35/35 PASS, 0 fail.
- `node scripts/perf-qr01.mjs` — 85 ms, 88/88 positions, 67 puzzles.
- `node scripts/perf-qr02.mjs` — median 31 ms, p95 32 ms.
- `docs/SCT_Пояснювальна_записка.pdf` — 33 pages, TOC verified.

**Initial observations**
- Existing `docs/images/` has 7 diagram PNGs (`er_diagram`, `use_case_diagram`, `component_diagram`, `architecture_deployment`, `sequence_import_eval`, `state_lifecycle`, `dfd_security`) and 9 screenshots. Only `sequence_import_eval.mmd` has a source; the other diagrams are binary-only, so reproducibility is a gap.
- No diagram source directory exists yet.
- Renderer gap: need to install/use a Mermaid CLI or generate SVG directly.
- The report has 16 figure captions (7 diagrams + 9 screenshots) and 2 tables.
- The report’s Table 3.1 is explicitly a sample of key module suites; it is not the full 147-test matrix.
- The report’s perf paragraph uses ranges 85–112 ms and 26–31 / 32–36 ms to avoid overfitting one run.

**Phase 0 result:** DONE.
- Baseline logs copied to `evidence/`.
- DOCX/PDF facts extracted to `evidence/report_extract.txt` and `evidence/pdf_pages.txt`.
- `docs/AUDIT_BASELINE.md` written.
- Baseline is green: typecheck 0, tests 147/147 (42 suites), build OK, E2E 35/35, QR-01 85 ms, QR-02 median 31 / p95 32 ms, PDF 33 pages, 16 figures.

**Next:** Phase 1 — git audit.

---

## 2026-12-01 — Phase 1 completed (git audit)

**Result:** `docs/AUDIT_GIT.md` written; status `PASS_WITH_NOTES`.

**Facts**
- Branch `main`, HEAD `b2dda2e`, `origin/main` same, ahead/behind 0/0.
- Working tree dirty: 13 staged files (+2598/−11), 25 unstaged (+523/−85), 56 untracked.
- No secrets found in source/index/history; no `.gitattributes`; `core.autocrlf=true`.
- Line endings: 312 LF, 73 binary, 3 none.
- `CODE_QUALITY_REVIEW.md` and `freebuff-realtime/*` are tracked and clean, not untracked.
- No commits, resets, checkouts, cleans or pushes performed.

**Risk notes**
- Large generated/binary files, `docs/backup/`, `.supergoal/`, `docs/bench/` need an explicit policy before a commit.
- `README.md` references a `LICENSE` file that is absent.
- Historical documents contain stale numbers and must be labelled historical.

## 2026-12-01 — Phase 2 in progress (report audit)

**Baseline correction.** The current DOCX/PDF were re-saved at 30.11.2026 23:59:19 and now have **35 pages**, not 33. The TOC matches the current headings: 7/10/10/11/13/13/14/19/22/22/22/23/26/28/31/33/33/34/35. `docs/AUDIT_BASELINE.md` and `docs/AUDIT_REPORT.md` were corrected.

**Verified additional claims**
- `evaluatePosition` 10,000/10,000 identical: `{"runs":10000,"same":10000,"first":{"score_cp":70,"best_move":"b1c3","depth":1,"source":"minimax"}}`; `evidence/determinism-10k.txt`.
- Engine bench `node scripts/bench-engine.mjs --depth 12`: `valid=100/100`, `matched=99`, `matchPct=99`, `minDepth=12`, `meanMs=9`, `p95Ms=27`, `engineVersion=19.0.1`; `evidence/bench-engine.txt`.
- Stress-import scripts launched in background; results will be appended.

**Confirmed DOCX discrepancies to fix**
- §2.1 still says 8 tables and lists the old 8 names, while the conclusions say 10 and `analysis_job` is item 9. Actual schema: 10 tables (`users`, `trainer_student`, `game`, `position_eval`, `game_move`, `move_classification`, `puzzle`, `puzzle_attempt`, `access_denial_log`, `analysis_job`).
- §2.2 says two actors; actual roles are `player`, `trainer`, `admin`.
- §2.2 evaluation formula is the old material + center/advancement model; actual code uses material + 6 piece-square tables, king 20000, mate ±10000, draw 0, then Alpha-Beta Minimax.
- §2.2 classifier lists 5 categories and unconditional book for the first 5 moves; actual 6 categories, book only when `halfMove <= 5` and `evalLoss <= 50`, `excellent` only for the best move with loss ≤ 10.
- §2.2 Leitner is described as 1-based `R ∈ [1,5]`; actual level is 0-based, derived from consecutive correct answers, with `REPETITION_INTERVALS = [1,3,7,14,30]`; SM-2 is an optional `algorithm: 'sm2'` path.
- §3.1 claims worker memory < 25 MB and CPU 2–5 ms without measurement.
- §3.4 claims 1000-game pagination < 200 ms without a test/benchmark.
- Conclusions still say "5 категорій" and list "сесії" among the 10 tables.
- Appendix A/B still show stale signatures; Appendix C was already updated to the durable queue.
