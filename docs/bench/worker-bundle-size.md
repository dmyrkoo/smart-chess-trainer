# Worker bundle size — in-Worker Stockfish WASM (2026-11-30)

Measured with `npm run build` (default) and `SCT_WASM_ENGINE=1 npx vite build` (opt-in engine).

| Build | `dist/chess/index.js` raw / gzip | Engine chunk raw / gzip | `.wasm` raw / gzip | Total gzip |
|---|---|---|---|---|
| Baseline `b2dda2e` | 271 883 B / — | — | — | ~70 kB |
| Default (this run) | 272 984 B (+0.40 %) / 70.06 kB | — (tree-shaken) | 0 files | 70.06 kB |
| `SCT_WASM_ENGINE=1` | 273 032 B / 70.07 kB | `wasm-stockfish-*.js` 48.82 kB / 15.32 kB | `stockfish-*.wasm` 1 845.97 kB / 1 196.59 kB | **≈ 1 282 kB** |

| Workers limit | Limit (compressed) | Flagged build | Result |
|---|---|---|---|
| Free plan script size | 3 MB | ≈ 1.25 MB | PASS |
| Paid plan script size | 10 MB | ≈ 1.25 MB | PASS |
| Free plan CPU per request | ~10 ms | depth 12 ≈ 200–300 ms CPU | **FAIL** → opt-in, dev/local only |

Smoke test (`wrangler dev -c dist/chess/wrangler.json --var EVAL_MODE:wasm`), `POST /api/positions/analyze`:

- `r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4` → `source: stockfish`, depth 12, `b1c3` (legal), 0.29 s
- `r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 b - - 3 10` → `source: stockfish`, depth 12, `a8c8` (legal), 0.22 s

The freebuff `deploy.json` uploads only `index.js`, so the default build (no engine, no `.wasm`) remains the deployable artifact.
