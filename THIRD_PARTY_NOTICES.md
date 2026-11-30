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
