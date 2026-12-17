import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseInfoLine, parseBestMove, toEvalResult, isUciMove } from '../src/shared/uci.ts'

const START_W = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const START_B = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

describe('UCI parser (Stockfish WASM engine)', () => {
  it('parses a centipawn info line', () => {
    const info = parseInfoLine('info depth 14 seldepth 20 multipv 1 score cp 35 nodes 120000 nps 900000 pv e2e4 e7e5 g1f3')
    assert.ok(info)
    assert.equal(info.depth, 14)
    assert.equal(info.seldepth, 20)
    assert.equal(info.scoreCp, 35)
    assert.deepEqual(info.pv, ['e2e4', 'e7e5', 'g1f3'])
  })

  it('maps a positive mate to the shared mate convention', () => {
    const info = parseInfoLine('info depth 12 score mate 2 pv d1h5 g7g6 h5f7')
    assert.equal(info?.mate, 2)
    const res = toEvalResult(START_W, info, parseBestMove('bestmove d1h5'))
    assert.equal(res.score_cp, 9800)
    assert.equal(res.source, 'stockfish')
  })

  it('maps a negative mate (side to move is getting mated)', () => {
    const info = parseInfoLine('info depth 10 score mate -3 pv a2a3')
    const res = toEvalResult(START_W, info, null)
    assert.equal(res.score_cp, -9700)
  })

  it('flips the score to White POV when Black is to move', () => {
    const info = parseInfoLine('info depth 12 score cp 50 pv e7e5')
    const res = toEvalResult(START_B, info, parseBestMove('bestmove e7e5'))
    assert.equal(res.score_cp, -50)
    const mateInfo = parseInfoLine('info depth 12 score mate 1 pv d8h4')
    assert.equal(toEvalResult(START_B, mateInfo, null).score_cp, -9900)
  })

  it('ignores lowerbound and upperbound lines', () => {
    assert.equal(parseInfoLine('info depth 12 score cp 40 lowerbound pv e2e4'), null)
    assert.equal(parseInfoLine('info depth 12 score cp 40 upperbound pv e2e4'), null)
  })

  it('ignores secondary multipv lines', () => {
    assert.equal(parseInfoLine('info depth 12 multipv 2 score cp 20 pv d2d4'), null)
    assert.ok(parseInfoLine('info depth 12 multipv 1 score cp 30 pv e2e4'))
  })

  it('returns null for malformed or non-info lines', () => {
    assert.equal(parseInfoLine('readyok'), null)
    assert.equal(parseInfoLine('info string NNUE evaluation using nn-abc.nnue'), null)
    assert.equal(parseInfoLine('info score cp 20 pv e2e4'), null)
    assert.equal(parseInfoLine('info depth 5 score cp abc pv e2e4'), null)
    assert.equal(parseInfoLine('info depth 5 score cp 10 pv zz99'), null)
  })

  it('parses bestmove (none) as a null best move', () => {
    assert.deepEqual(parseBestMove('bestmove (none)'), { best: null })
    assert.equal(parseBestMove('info depth 1'), null)
  })

  it('parses promotion moves and ponder', () => {
    const bm = parseBestMove('bestmove e7e8q ponder d8e8')
    assert.deepEqual(bm, { best: 'e7e8q', ponder: 'd8e8' })
    assert.ok(isUciMove('a2a1n'))
    assert.ok(!isUciMove('e7e8k'))
  })

  it('keeps a null score when the info line has no score', () => {
    const info = parseInfoLine('info depth 3 seldepth 3 nodes 100 pv g1f3')
    assert.ok(info)
    assert.equal(info.scoreCp, undefined)
    assert.equal(info.mate, undefined)
    const res = toEvalResult(START_W, info, null)
    assert.equal(res.score_cp, 0)
    assert.equal(res.best_move, 'g1f3')
  })

  it('prefers bestmove over the pv head and reports depth 0 without info', () => {
    const res = toEvalResult(START_W, null, parseBestMove('bestmove g1f3'))
    assert.equal(res.best_move, 'g1f3')
    assert.equal(res.depth, 0)
  })
})
