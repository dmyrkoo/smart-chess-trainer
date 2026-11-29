# SCT — competitive research + updated planning (2026-11-27)

**Context:** you're on Codex, ~2h30m of weekly budget left, target 75%. This note
covers (1) the research targets you named, (2) what to actually "borrow", (3) the
updated plan. I could not browse the web from this session — treat every URL claim
as a **lead to verify**, not a fact. Each item has a 5-minute verification recipe.

---

## 1. Research targets — what to look for and why

### 1.1 usedeft.dev
- **What to check:** is it a chess-training SaaS? What's its pricing, feature grid, onboarding, puzzle UX?
- **Why it matters:** closest "product" analog for SCT's positioning and feature-gap analysis.
- **Verify (5 min):** open the site, screenshot the pricing + feature table, note 3 features SCT lacks.

### 1.2 HuggingFace chess models
- **Search terms:** `chess puzzle`, `chess engine`, `chess evaluation`, `lichess puzzle`, `chess PGN`.
- **Likely finds:** puzzle datasets (Lichess puzzle DB mirrors), eval models, opening classifiers.
- **Why:** a HF dataset can replace the manual puzzle book; a HF model can replace Minimax.
- **Verify (5 min):** search HF datasets for "lichess puzzle", check license (CC0 = safe), row count, columns.
- **Decision rule:** if a CC0 puzzle dataset with FEN + solution + themes exists → use it for the P0 puzzle bank (see `docs/CHESS_DATASETS.md`).

### 1.3 Rookhub (rookhub / "rook" chess)
- **What to check:** is it open source? what's its stack, puzzle format, review UX?
- **Why:** potential code/architecture to borrow (board, PGN parsing, spaced repetition).
- **Verify (5 min):** search GitHub for "rookhub chess" / "rook chess trainer"; check license.
- **Borrow candidates:** board component, PGN parser, review keyboard model.

### 1.4 Open-source analogs on GitHub
- **Search terms:** `chess trainer`, `chess puzzle trainer`, `spaced repetition chess`, `chess PGN analyzer`.
- **Known projects to check:** `lichess-org/chess-openings` (ECO, CC0), `lichess-org/lila` (huge, not borrowable wholesale), `ornicar/lila`, `niklasf/shakmaty` (Rust chess lib), `josefs/chess.js` (already used).
- **Borrow candidates:** ECO opening detection, puzzle DB schema, UCI validation edge cases.

### 1.5 onyx-chess-lab — https://github.com/ArguedasG/onyx-chess-lab
- **What to check:** license, stack, what it actually implements (analysis? puzzles? review?).
- **Why:** you explicitly want to "steal code" — only do this if the license is MIT/Apache/CC0.
- **Verify (5 min):** open the repo, read LICENSE, list top-level dirs, check last commit.
- **Borrow candidates:** eval UI, board integration, puzzle generation, test fixtures.
- **Hard rule:** if license is GPL → do not copy into SCT; if MIT/Apache → copy with attribution.

### 1.6 ChessInsights (Chrome extension) — cfddjpjmlglocfklgiibfcongpfdbimc
- **What to check:** what insights does it show (accuracy, blunder rate, opening stats)? UX patterns?
- **Why:** feature-gap source for SCT's "insights" and trainer dashboard.
- **Verify (5 min):** read the store listing screenshots + description; note 3 metrics SCT lacks.

### 1.7 Reddit monitoring
- **Search:** r/chess, r/chessbeginners, r/ChessAnalysis for "trainer", "puzzle app", "analyze my game", "spaced repetition".
- **Why:** real pain points → prioritize features users actually want.
- **Verify (10 min):** top 10 posts of the month, extract 5 recurring complaints, map to SCT gaps.

### 1.8 ChessMonitor / ChessStalker
- **What to check:** what they monitor (lichess/chess.com accounts?), what they report, pricing.
- **Why:** "monitor my games" is a plausible SCT feature; also a competitor for the "insights" niche.
- **Verify (5 min each):** store page / landing page, note the core loop and the paywall line.

---

## 2. What to actually borrow (ranked by value/effort)

| Borrow | From | License gate | Value | Effort |
|---|---|---|---|---|
| Puzzle bank (10k+ CC0) | Lichess puzzle DB / HF mirror | CC0 ✅ | P0 | 1–2 days |
| ECO opening detection | lichess-org/chess-openings | CC0 ✅ | P1 | 0.5 day |
| Multi-move solution lines | onyx / lila patterns | MIT/Apache only | P1 | 1 day |
| Eval UI + accuracy metrics | ChessInsights UX | n/a (UI only) | P2 | 0.5 day |
| Board/PGN edge cases | chess.js issues / shakmaty tests | MIT ✅ | P1 | 0.5 day |
| "Monitor my games" loop | ChessMonitor concept | n/a | P2 (future) | 2+ days |

**Do NOT copy:** GPL code (Stockfish binary, some engines), lila wholesale, anything without a clear license.

---

## 3. Updated plan (fits the 2h30m + 75% target)

### Already done (P0/P1 fixes, 51/51 tests green)
Phases 1–6 of the earlier remediation: test foundation, IDOR/UCI/leak, QR-01 concurrency, demo auth, FR-14 trainer, review/scheduling. Phase 7 (10MB/source/cascade) is mid-flight.

### Now (next ~2h30m, Codex)
1. **Finish Phase 7** (10MB JSON boundary, `source` persistence, cascade) — 20 min.
2. **Phase 8** (help dialog, analysis/loading/error states) — 20 min.
3. **Phase 9** (docs truth: README, handoff, matrix) — 20 min.
4. **Dispatch the UPDATED verification `/goal`** (see `plans/UPDATED_GOAL_PROMPT.md`) — runs autonomously, ~150 min budget, prints AUDIT_COMPLETE.
5. **While it runs:** do the 5-minute research verifications above in parallel; paste findings into `docs/COMPETITOR_RESEARCH.md`.

### Next session (after verification, for 98/100)
- Import Lichess puzzle DB (P0) + ECO openings (P1) per `docs/CHESS_DATASETS.md`.
- Multi-move solution lines + error explanations (P1).
- Real engine (Stockfish WASM/service) behind the existing adapter interface (P1).
- Rate limiting + admin audit UI + WCAG AA (P1/P2).

---

## 4. Immediate next action
Run the updated `/goal` from `plans/UPDATED_GOAL_PROMPT.md` in Codex. It is
dispatch-ready and protects the 75% target (timebox, criteria checksum, trust-prior cap,
dev-server handling, honest failure).