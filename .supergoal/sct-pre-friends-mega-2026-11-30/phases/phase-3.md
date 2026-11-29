SUPERGOAL_PHASE_START
Phase: 3 of 5 — Complete Diagram Suite (7/7)
Task: Generate 4 missing coursework & diploma diagrams in docs/images/ using Mermaid rendered to clean high-res PNGs.
Mandatory commands: ls docs/images/
Acceptance criteria: 4
Evidence required: 4 new PNG files exist in docs/images/ (> 10 KB each), visually verified readable Ukrainian labels
Depends on phases: 1, 2

## Work
- Render 4 Mermaid diagrams via Playwright/Chromium to `docs/images/` (white background, crisp typography, Ukrainian labels):
  1. `docs/images/sequence_import_eval.png` — Sequence: `Користувач -> SPA -> Hono Worker (201 analyzing) -> waitUntil/Queue -> Lichess Cloud -> Stockfish -> Minimax -> D1 -> UI Polling`.
  2. `docs/images/architecture_deployment.png` — Deployment/Architecture: `Browser (React 19 + WebAudio) <-> Cloudflare Worker (Hono + RateLimit + Auth) <-> D1 SQLite + External Eval (Lichess / Stockfish HTTP or Local Bridge)`.
  3. `docs/images/state_lifecycle.png` — State Diagram: Game lifecycle (`importing -> analyzing -> complete / failed`) + Puzzle SM-2/Leitner buckets (`new -> learning -> review -> overdue`).
  4. `docs/images/dfd_security.png` — Data Flow & Trust Boundaries: `Guest / Player / Trainer / Admin`, `canAccessGame` IDOR guard, `access_denial_log`, `correct_move` strip before attempt.
- Visually inspect each PNG using `read_file` to confirm zero clipped text or overlapping nodes.

## Acceptance Criteria
1. All 4 PNGs exist in `docs/images/` alongside existing `use_case_diagram.png`, `er_diagram.png`, `component_diagram.png`.
2. Each PNG is > 10 KB and >= 1000px wide.
3. Visual inspection confirms Ukrainian labels are readable with zero overlapping boxes.
4. No temporary HTML scratch files left in `docs/images/`.

[Agent will print SUPERGOAL_PHASE_VERIFY and SUPERGOAL_PHASE_DONE here during execution]
