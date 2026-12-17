#!/usr/bin/env node
/**
 * Node harness for the same Stockfish WASM build the browser uses.
 *   node scripts/engine-node.mjs "<fen>" [depth]
 * Prints one JSON line: {fen, depth, best, scoreCp, mate, ms, legal}.
 * Also exports `createNodeEngine()` for scripts/bench-engine.mjs.
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { parseInfoLine, parseBestMove, toEvalResult } from '../src/shared/uci.ts'

const require = createRequire(import.meta.url)

export function createNodeEngine() {
  const initEngine = require('stockfish')
  let pending = null
  const engine = initEngine('lite-single', (line) => {
    if (pending) pending(String(line))
  })

  function waitFor(predicate, timeoutMs) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending = null
        reject(new Error('engine timeout'))
      }, timeoutMs)
      pending = (line) => {
        if (predicate(line)) {
          clearTimeout(timer)
          pending = null
          resolve(line)
        }
      }
    })
  }

  let ready = (async () => {
    const ok = waitFor((l) => l === 'uciok', 30000)
    engine.processCommand('uci')
    await ok
  })()

  async function analyse(fen, depth = 12, timeoutMs = 60000) {
    await ready
    const isReady = waitFor((l) => l === 'readyok', 10000)
    engine.processCommand('ucinewgame')
    engine.processCommand('isready')
    await isReady
    let lastInfo = null
    const started = Date.now()
    const done = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending = null
        reject(new Error('engine timeout'))
      }, timeoutMs)
      pending = (line) => {
        const info = parseInfoLine(line)
        if (info) lastInfo = info
        const best = parseBestMove(line)
        if (best) {
          clearTimeout(timer)
          pending = null
          resolve(best)
        }
      }
    })
    engine.processCommand(`position fen ${fen}`)
    engine.processCommand(`go depth ${depth}`)
    const best = await done
    return { info: lastInfo, best, result: toEvalResult(fen, lastInfo, best), ms: Date.now() - started }
  }

  return {
    analyse,
    terminate: () => engine.terminate(),
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const fen = process.argv[2] || new Chess().fen()
  const depth = Number(process.argv[3] || 14)
  const engine = createNodeEngine()
  try {
    const { info, result, ms } = await engine.analyse(fen, depth)
    let legal = false
    if (result.best_move) {
      const chess = new Chess(fen)
      try {
        chess.move({ from: result.best_move.slice(0, 2), to: result.best_move.slice(2, 4), promotion: result.best_move[4] })
        legal = true
      } catch {
        legal = false
      }
    }
    console.log(JSON.stringify({ fen, depth: result.depth, best: result.best_move, scoreCp: result.score_cp, mate: info?.mate ?? null, ms, legal }))
    engine.terminate()
    process.exit(legal ? 0 : 1)
  } catch (err) {
    console.error(JSON.stringify({ fen, error: String(err) }))
    engine.terminate()
    process.exit(1)
  }
}
