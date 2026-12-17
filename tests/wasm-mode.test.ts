import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { evaluatePosition, evaluatePositionAsync, type EngineLike } from '../src/shared/eval-adapter.ts'
import { parseBestMove, parseInfoLine, toEvalResult } from '../src/shared/uci.ts'
import { createEngineForRequest, WASM_ENGINE_COMPILED } from '../src/worker/engine/index.ts'

const MIDDLEGAME = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'

function isLegal(fen: string, uci: string | null): boolean {
  if (!uci) return false
  try {
    new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return true
  } catch {
    return false
  }
}

describe('EVAL_MODE=wasm (opt-in in-Worker Stockfish)', () => {
  it('uses the engine result when the engine answers', async () => {
    const fake: EngineLike = {
      analyse: async (fen) =>
        toEvalResult(fen, parseInfoLine('info depth 12 score cp 35 pv e1g1'), parseBestMove('bestmove e1g1')),
    }
    const res = await evaluatePositionAsync(MIDDLEGAME, 2, { mode: 'wasm', engine: fake })
    assert.deepEqual(res, { score_cp: 35, best_move: 'e1g1', depth: 12, source: 'stockfish' })
  })

  it('falls back to minimax when the engine throws', async () => {
    const broken: EngineLike = { analyse: async () => { throw new Error('boom') } }
    const res = await evaluatePositionAsync(MIDDLEGAME, 1, { mode: 'wasm', engine: broken })
    assert.equal(res.source, 'minimax')
    assert.ok(isLegal(MIDDLEGAME, res.best_move))
  })

  it('falls back to minimax when the engine times out', async () => {
    const slow: EngineLike = {
      analyse: (_fen, _depth, timeoutMs) =>
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs)),
    }
    const res = await evaluatePositionAsync(MIDDLEGAME, 1, { mode: 'wasm', engine: slow, engineTimeoutMs: 20 })
    assert.equal(res.source, 'minimax')
    assert.ok(isLegal(MIDDLEGAME, res.best_move))
  })

  it('uses minimax without touching the network when no engine is compiled in', async () => {
    const originalFetch = globalThis.fetch
    let fetches = 0
    globalThis.fetch = (async () => {
      fetches++
      throw new Error('network must not be used in wasm mode')
    }) as typeof fetch
    try {
      assert.equal(WASM_ENGINE_COMPILED, false)
      const engine = await createEngineForRequest('wasm')
      assert.equal(engine, null)
      const res = await evaluatePositionAsync(MIDDLEGAME, 1, { mode: 'wasm', engine })
      assert.deepEqual(res, evaluatePosition(MIDDLEGAME, 1))
      assert.equal(fetches, 0)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('keeps static minimax deterministic', () => {
    assert.deepEqual(evaluatePosition(MIDDLEGAME, 2), evaluatePosition(MIDDLEGAME, 2))
  })
})
