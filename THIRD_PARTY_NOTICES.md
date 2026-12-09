# Third-party notices

## Stockfish.js 19.0.1 — GPL-3.0

- **Package:** [`stockfish`](https://www.npmjs.com/package/stockfish) `19.0.1` (exact pin in `package.json`)
- **Licence:** GNU General Public License v3.0 (engine code). Full text: `node_modules/stockfish/Copying.txt`, also copied to `public/engine/COPYING.txt` next to the engine.
- **Upstream source:** https://github.com/nmrugg/stockfish.js (tag `v19.0.1`) and https://github.com/official-stockfish/Stockfish
- **Files used:** `bin/stockfish-19-lite-single.js` + `bin/stockfish-19-lite-single.wasm` (single-threaded, no `SharedArrayBuffer`, no cross-origin isolation needed), copied **unmodified** to `public/engine/stockfish.js` / `public/engine/stockfish.wasm` by `scripts/copy-engine.mjs`.

### How SCT uses it

Smart Chess Trainer (MIT) does not include, link or modify Stockfish source code. The engine is shipped as a separate, unmodified program that SCT talks to only over the UCI text protocol:

- in the browser through a Web Worker (`postMessage` UCI lines), opt-in via the "Локальний рушій" toggle;
- in Node.js (benchmark harness `scripts/engine-node.mjs`) through the package's own `require('stockfish')` interface;
- optionally inside the Cloudflare Worker when built with `SCT_WASM_ENGINE=1` (development only, see README).

Anyone receiving the engine files can obtain the corresponding source from the upstream links above under GPL-3.0.

## Online data services (queried at runtime, nothing redistributed)

SCT sends only a position (FEN) or a public username to these services, with the generic
User-Agent `SmartChessTrainer/1.0 (+coursework project)`. Answers are cached per Worker
isolate and rate-limited per player; no data from them is bundled with SCT.

| Service | Used for | Endpoint |
|---|---|---|
| Lichess Cloud Evaluation | position evaluation | `lichess.org/api/cloud-eval` |
| Lichess Syzygy tablebase | exact endgame results (≤ 7 pieces) | `tablebase.lichess.org/standard` |
| Lichess Opening Explorer (masters) | master-game move statistics, novelties | `explorer.lichess.org/masters` |
| Lichess Games API | importing the player's own / an opponent's public games | `lichess.org/api/games/user/{username}` |
| Chess.com Published-Data API | importing the player's own public games | `api.chess.com/pub/player/{username}/games/...` |
| chessdb.cn (Chess Cloud Database) | position evaluation, scores of all moves | `www.chessdb.cn/cdb.php` |
| stockfish.online | fallback evaluation | `stockfish.online/api/s/v2.php` |

The terms of use of each service apply; check them before any commercial deployment.

## Credited idea: The Grand Novelty Grinder — Apache-2.0

- **Project:** "The Grand Novelty Grinder" by Sami Kiminki, licensed under the Apache License 2.0.
- **What SCT takes:** only the idea — engine-approved moves that masters rarely or never played
  are surfaced as novelties. SCT contains **no code** from it: `src/shared/masters.ts` is an
  independent implementation that uses chessdb.cn instead of Lc0 and the Lichess masters
  database for frequencies.

## Open demo data

The Lichess puzzle demo and Lichess benchmark fixture are from the [Lichess Open Database](https://database.lichess.org/#puzzles) (CC0). The Scholar’s Mate PGN is a synthetic demonstration game.
