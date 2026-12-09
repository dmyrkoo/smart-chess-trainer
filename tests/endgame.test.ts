import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import {
  evaluatePositionAsync,
  fetchTablebaseEval,
  isTablebasePosition,
  TABLEBASE_MAX_PIECES,
} from '../src/shared/eval-adapter.ts'
import { buildRecommendations, ENDGAME_STUDIES } from '../src/shared/recommendations.ts'
import type { MistakeStats } from '../src/shared/mistake-stats.ts'

const LUCENA = '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1'

const tbResponse = (body: Record<string, unknown>) =>
  new Response(JSON.stringify({ checkmate: false, stalemate: false, moves: [{ uci: 'c1d1', san: 'Rd1+' }], ...body }), { status: 200 })

describe('Syzygy tablebase adapter', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('only asks for ≤ 7 pieces without castling rights', () => {
    assert.ok(isTablebasePosition(LUCENA))
    assert.ok(!isTablebasePosition(new Chess().fen()))
    assert.ok(!isTablebasePosition('r3k3/8/8/8/8/8/8/4K3 b q - 0 1')) // castling right left
    assert.equal(TABLEBASE_MAX_PIECES, 7)
  })

  it('maps categories to White-POV scores and keeps DTZ/DTM', async () => {
    let url = ''
    globalThis.fetch = (async (input: string) => {
      url = String(input)
      return tbResponse({ category: 'win', dtz: 15, dtm: 41 })
    }) as typeof fetch
    const win = await fetchTablebaseEval(LUCENA)
    assert.match(url, /^https:\/\/tablebase\.lichess\.org\/standard\?fen=/)
    assert.equal(win?.source, 'tablebase')
    assert.equal(win?.best_move, 'c1d1')
    assert.equal(win?.score_cp, 8000) // mate in 21 moves: decisive, outside the mate band
    assert.deepEqual(win?.tablebase, { category: 'win', dtz: 15, dtm: 41 })

    // Black to move and lost, mate in 2 → White mates: +9800.
    globalThis.fetch = (async () => tbResponse({ category: 'loss', dtz: -3, dtm: -3 })) as typeof fetch
    assert.equal((await fetchTablebaseEval('4k3/8/8/8/8/8/8/R3K3 b - - 0 1'))?.score_cp, 9800)

    // Cursed win (50-move rule) is a draw.
    globalThis.fetch = (async () => tbResponse({ category: 'cursed-win', dtz: 101, dtm: null })) as typeof fetch
    const cursed = await fetchTablebaseEval(LUCENA)
    assert.equal(cursed?.score_cp, 0)
    assert.equal(cursed?.tablebase?.category, 'draw')
  })

  it('returns null for unknown, terminal and failed lookups', async () => {
    globalThis.fetch = (async () => tbResponse({ category: 'unknown' })) as typeof fetch
    assert.equal(await fetchTablebaseEval(LUCENA), null)
    globalThis.fetch = (async () => tbResponse({ category: 'loss', checkmate: true, moves: [] })) as typeof fetch
    assert.equal(await fetchTablebaseEval(LUCENA), null)
    let calls = 0
    globalThis.fetch = (async () => {
      calls++
      throw new TypeError('offline')
    }) as typeof fetch
    assert.equal(await fetchTablebaseEval(LUCENA, 100, 2), null)
    assert.equal(calls, 3)
    calls = 0
    assert.equal(await fetchTablebaseEval(new Chess().fen()), null)
    assert.equal(calls, 0, 'positions outside the tables never hit the network')
  })

  it('answers first in the live chain for endgames and is skipped otherwise', async () => {
    const hits: string[] = []
    globalThis.fetch = (async (input: string) => {
      const u = String(input)
      hits.push(u.includes('tablebase') ? 'tablebase' : u.includes('lichess') ? 'lichess' : 'other')
      if (u.includes('tablebase')) return tbResponse({ category: 'draw', dtz: 0, dtm: 0 })
      return new Response('{}', { status: 404 })
    }) as typeof fetch
    const res = await evaluatePositionAsync('4k3/7R/r7/3PK3/8/8/8/8 b - - 0 1', 1, { timeoutMs: 200, retries: 0 })
    assert.equal(res.source, 'tablebase')
    assert.equal(res.score_cp, 0)
    assert.deepEqual(hits, ['tablebase'])

    hits.length = 0
    await evaluatePositionAsync(new Chess().fen(), 1, { timeoutMs: 200, retries: 0, chessdb: false, stockfishUrl: 'none' })
    assert.deepEqual(hits, ['lichess'])
  })
})

describe('Endgame studies and training recommendations', () => {
  it('ships legal ≤ 7-piece study positions', () => {
    assert.ok(ENDGAME_STUDIES.length >= 5)
    for (const s of ENDGAME_STUDIES) {
      const chess = new Chess(s.fen)
      assert.ok(!chess.isGameOver(), s.id)
      assert.ok(isTablebasePosition(s.fen), `${s.id} must be in the tablebase`)
    }
  })

  const stats = (phase: { opening: number; middlegame: number; endgame: number }, blunders = 0): MistakeStats => ({
    games: 5,
    totals: { blunder: blunders, mistake: phase.opening + phase.middlegame + phase.endgame - blunders, inaccuracy: 0 },
    by_phase: {
      opening: { blunder: 0, mistake: phase.opening, inaccuracy: 0 },
      middlegame: { blunder: 0, mistake: phase.middlegame, inaccuracy: 0 },
      endgame: { blunder: 0, mistake: phase.endgame, inaccuracy: 0 },
    },
    by_opening: [{ eco: 'C50', name: 'Італійська партія', games: 3, blunder: 0, mistake: phase.opening, inaccuracy: 0 }],
  })

  it('recommends endgame training when the endgame holds the errors', () => {
    const recs = buildRecommendations(stats({ opening: 0, middlegame: 1, endgame: 4 }))
    assert.equal(recs[0].kind, 'endgame')
    assert.match(recs[0].text, /80%/)
  })

  it('points to the weakest opening and to tactics, strongest signal first', () => {
    const recs = buildRecommendations(stats({ opening: 3, middlegame: 5, endgame: 0 }, 4))
    assert.deepEqual(recs.map((r) => r.kind), ['tactics', 'opening'])
    assert.deepEqual(recs[1].opening, { eco: 'C50', name: 'Італійська партія' })
  })

  it('is empty without errors and falls back to tactics otherwise', () => {
    assert.deepEqual(buildRecommendations(stats({ opening: 0, middlegame: 0, endgame: 0 })), [])
    assert.deepEqual(buildRecommendations(stats({ opening: 1, middlegame: 0, endgame: 1 })).map((r) => r.kind), ['tactics'])
  })
})
