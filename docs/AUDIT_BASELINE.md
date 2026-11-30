# AUDIT_BASELINE — SCT, 30.11.2026

**Run:** `.supergoal/sct-audit-diagrams-20261130`
**Purpose:** freeze the starting state before the audit. Every later claim is compared against this file.
**Status:** PASS — baseline is green.

## 1. Environment

| Item | Value |
|---|---|
| OS | Windows, PowerShell (`pwsh`) |
| Node | v26.3.1 |
| npm | 11.16.0 |
| Python | 3.12.6 (Word COM only via `py -3.11`) |
| Git | 2.49.0.windows.1 |
| Dev server | `http://127.0.0.1:5184` (was already listening, PID 21276) |
| Renderers on PATH | none: `dot`, `mmdc`, `pandoc` missing |

## 2. Git snapshot

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `b2dda2e` (`chore: clean up root directory...`) |
| Remote | `origin https://github.com/dmyrkoo/smart-chess-trainer.git` |
| Tracking | `main...origin/main` (no ahead/behind marker in status) |
| Working tree | dirty: staged + unstaged + untracked files |
| Commit made by this audit | none |

Full evidence: `evidence/git-status.txt`, `evidence/git-log.txt`, `evidence/git-remote.txt`, `evidence/git-diff-stat.txt`.

## 3. Engineering baseline

| Command | Exit | Result |
|---|---:|---|
| `npm run typecheck` | 0 | 0 errors |
| `npm test` | 0 | **147/147 tests**, 42 suites, 0 fail, 0 skipped |
| `npm run build` | 0 | worker `dist/chess/index.js` 282.31 kB (gzip 72.77 kB); client JS 352.30 kB (gzip 109.92 kB); CSS 47.40 kB (gzip 11.57 kB) |
| `npm run test:e2e` | 0 | **35/35 PASS**, 0 FAIL, 6 spec files |
| `node scripts/perf-qr01.mjs` | 0 | 85 ms; 88/88 positions; 67 puzzles; `complete` |
| `node scripts/perf-qr02.mjs` | 0 | median 31 ms; p95 32 ms; budget 3000 ms |

Evidence: `evidence/typecheck.txt`, `evidence/test.txt`, `evidence/build.txt`, `evidence/e2e.txt`, `evidence/qr01.txt`, `evidence/qr02.txt`.

### Perf variability

Two consecutive runs produced:

| Probe | Run A | Run B | Report range |
|---|---:|---:|---|
| QR-01 import response | 112 ms | 85 ms | 85–112 ms |
| QR-02 median | 26 ms | 31 ms | 26–31 ms |
| QR-02 p95 | 36 ms | 32 ms | 32–36 ms |

The report intentionally uses ranges rather than a single sample.

## 4. Report baseline

| Item | Value |
|---|---|
| DOCX | `docs/SCT_Пояснювальна_записка.docx` |
| PDF | `docs/SCT_Пояснювальна_записка.pdf` |
| PDF pages | **35** (current file; the 33-page figure in the prompt was measured before the 23:59 re-save) |
| Paragraphs | 276 |
| Tables | 2 |
| Inline shapes | 16 |
| Figure captions (`Рис.`) | **16** |
| TOC | manual, no Word TOC field; page numbers verified against heading pages |
| TOC heading pages | 7, 10, 10, 11, 13, 13, 14, 19, 22, 22, 22, 23, 26, 28, 31, 33, 33, 34, 35 |

> **Baseline correction (01.12.2026).** The first baseline snapshot was taken at 23:55, when the report had 33 pages. The DOCX/PDF were re-saved at 23:59:19 after the baseline, and the current files have **35 pages**, a matching 35-page TOC and the same 16 figures. The prompt's "33 pages" and the old TOC sequence are stale. All later checks use the current 35-page files; evidence: `evidence/pdf_heading_pages.txt`.

Figure captions:

1. `Рис. 2.1.` ER-діаграма реляційної структури бази даних Cloudflare D1
2. `Рис. 2.2.` Діаграма прецедентів використання (Use-Case Diagram) системи SCT
3. `Рис. 2.3.` Діаграма компонентів (Component Diagram) клієнт-серверної архітектури
4. `Рис. 2.4.` Архітектура розгортання Smart Chess Trainer (Cloudflare Workers + D1)
5. `Рис. 2.5.` Діаграма послідовності асинхронного імпорту PGN та каскаду оцінки (QR-01)
6. `Рис. 2.6.` Діаграма станів життєвого циклу аналізу партії та інтервальних повторень
7. `Рис. 2.7.` Потоки даних і межі довіри (RBAC, IDOR, захист від витоку відповіді)
8. `Рис. 2.8.` Панель «Мої партії» з пагінацією та видаленням записів
9. `Рис. 2.9.` Огляд партії з бейджем дебюту ECO, графіком оцінки та інструментами аналізу
10. `Рис. 2.10.` Тактичний тренажер із фільтрацією за джерелом (Усі / З партій / З книг)
11. `Рис. 2.11.` Панель аудиту безпеки адміністратора (метрики та журнал access_denial_log)
12. `Рис. 3.1.` Інтерфейс модуля імпорту партії PGN та результатів класифікації ходів
13. `Рис. 3.1а.` Інтерфейс огляду партії та графік оцінки позицій
14. `Рис. 3.2.` Інтерфейс розв'язання персоналізованих вправ за методикою Лейтнера
15. `Рис. 3.2а.` Інтерфейс автономного аналізу позицій FEN
16. `Рис. 3.3.` Інтерфейс кабінету тренера для моніторингу прогресу учнів

Evidence: `evidence/report_extract.txt`, `evidence/pdf_pages.txt`.

## 5. Report claims already checked in this run

| Claim | Status | Evidence |
|---|---|---|
| 147 automated tests, 42 suites | confirmed | `npm test` |
| 35/35 E2E checks | confirmed | `npm run test:e2e` |
| 35-page PDF (current file) | confirmed | `pypdfium2`: 35 pages; `evidence/pdf_heading_pages.txt` |
| TOC page numbers match headings | confirmed | PDF heading scan: 7/10/10/11/13/13/14/19/22/22/22/23/26/28/31/33/33/34/35 |
| 16 figures | confirmed | `python-docx` captions + `inline_shapes` |
| 9 D1 tables | pending matrix check | `src/worker/db/schema.ts` |
| QR-01 / QR-02 ranges | confirmed across two runs | `evidence/qr01.txt`, `evidence/qr02.txt` |
| Port 5184 | confirmed | `vite.config.ts`, `wrangler.jsonc`, report paragraph 207 |
| Table 3.1 is a sample, not all 147 tests | confirmed | table caption + paragraph 225 |

## 6. Baseline gaps / risks

1. **Diagram reproducibility gap:** only `docs/images/sequence_import_eval.mmd` has a source. The other 6 diagram PNGs are binary-only.
2. **No diagram source tree:** `docs/diagrams/src/` does not exist yet.
3. **No renderer on PATH:** `dot`, `mmdc`, `pandoc` missing; Phase 4 must install or use a dependency-free SVG generator.
4. **Dirty git tree:** staged and unstaged changes mix code, tests, docs, generated artifacts, and backups. Phase 1 must classify them before any commit.
5. **Target-vs-actual stack gap:** the specification describes FastAPI/Celery/Redis/python-chess/local Stockfish; the code uses React/TypeScript/Workers/Hono/D1/chess.js/Cloud Eval/Minimax. Phase 5 must not conflate them.
6. **Unverified target features:** Lichess OAuth, Opening Explorer, Study Room, endgame recommendations, Zobrist-primary-key positions, 95% classification agreement, 10k Zobrist search ≤100 ms, encrypted OAuth tokens. Phase 5 must mark each honestly.

## 7. Evidence index

```
.supergoal/sct-audit-diagrams-20261130/evidence/
  typecheck.txt
  test.txt
  build.txt
  e2e.txt
  qr01.txt
  qr02.txt
  git-status.txt
  git-log.txt
  git-remote.txt
  git-diff-stat.txt
  report_extract.txt
  pdf_pages.txt
```

## 8. Next phase

Phase 1 — git audit: classify every changed/untracked group, scan for secrets and large files, check line endings, propose a safe commit plan without executing it.
