import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import {
  clocksFromGame,
  ecoFamily,
  ecoFromPgn,
  isTimeTrouble,
  parseClock,
  timeControlBaseMs,
  timeTroubleThresholdMs,
} from '../src/shared/pgn-meta.ts'
import { aggregateMistakes, type MistakeRow } from '../src/shared/mistake-stats.ts'
import { buildRecommendations } from '../src/shared/recommendations.ts'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { backfillPgnMeta } from '../src/worker/db/schema.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'

// chess.com style: ECO tag, 3+2, clocks after every move; Black blunders 3...Nf6?? with 0:00:12 left.
const CLOCKED = [
  '[Event "Live Chess"]', '[Site "Chess.com"]', '[White "opp"]', '[Black "SamplePlayer"]', '[Result "1-0"]',
  '[ECO "C20"]', '[TimeControl "180+2"]', '[Link "https://www.chess.com/game/live/1"]', '',
  '1. e4 {[%clk 0:03:01]} 1... e5 {[%clk 0:02:58]} 2. Bc4 {[%clk 0:03:00]} 2... Nc6 {[%clk 0:00:40]}',
  '3. Qh5 {[%clk 0:02:59]} 3... Nf6 {[%clk 0:00:12]} 4. Qxf7# {[%clk 0:02:58]} 1-0',
].join('\n')

describe('PGN clocks and time trouble', () => {
  it('parses [%clk] comments with and without fractions', () => {
    assert.equal(parseClock('[%clk 0:03:01.3]'), 181300)
    assert.equal(parseClock(' [%clk 1:00:00] '), 3600000)
    assert.equal(parseClock('Зівок.'), null)
    assert.equal(parseClock(undefined), null)
  })

  it('maps clocks to half-moves and reads the base time', () => {
    const chess = new Chess()
    chess.loadPgn(CLOCKED)
    assert.deepEqual(clocksFromGame(chess), [181000, 178000, 180000, 40000, 179000, 12000, 178000])
    assert.equal(timeControlBaseMs(CLOCKED), 180000)
    assert.equal(timeControlBaseMs('[TimeControl "1/86400"]'), null) // daily game
    const noClocks = new Chess()
    noClocks.loadPgn('1. e4 e5 *')
    assert.deepEqual(clocksFromGame(noClocks), [null, null])
  })

  it('scales the threshold with the time control', () => {
    assert.equal(timeTroubleThresholdMs(180000), 27000) // 3+2
    assert.equal(timeTroubleThresholdMs(60000), 10000) // bullet floor
    assert.equal(timeTroubleThresholdMs(600000), 30000) // rapid cap
    assert.equal(timeTroubleThresholdMs(null), 30000)
    assert.ok(isTimeTrouble(12000, 180000))
    assert.ok(!isTimeTrouble(40000, 180000))
    assert.ok(!isTimeTrouble(null, 180000))
  })
})

describe('ECO from PGN tags', () => {
  it('reads valid tags and maps them to Ukrainian families', () => {
    assert.equal(ecoFromPgn(CLOCKED), 'C20')
    assert.equal(ecoFromPgn('[ECO "?"]'), null)
    assert.deepEqual(ecoFamily('B12'), { eco: 'B10–B19', name: 'Захист Каро-Канн' })
    assert.deepEqual(ecoFamily('A00'), { eco: 'A00', name: 'Нерегулярний дебют' })
    assert.deepEqual(ecoFamily('E97'), { eco: 'E60–E99', name: 'Староіндійський захист' })
    assert.deepEqual(ecoFamily('D15'), { eco: 'D10–D19', name: 'Словʼянський захист' })
    assert.equal(ecoFamily('Z00'), null)
  })

  it('every ECO code A00–E99 belongs to exactly one family', () => {
    for (const letter of 'ABCDE') {
      for (let n = 0; n < 100; n++) {
        const code = `${letter}${String(n).padStart(2, '0')}`
        assert.ok(ecoFamily(code), `${code} has no family`)
      }
    }
  })
})

describe('Time trouble and ECO tags in the mistakes stats', () => {
  const row = (game_id: string, half_move: number, category: string, clock_ms: number | null): MistakeRow => ({
    game_id, half_move, category, fen_before: '8/8/8/8/8/8/8/8 w - -', clock_ms, time_base_ms: 180000,
  })

  it('counts errors below the threshold and groups openings by tag family', () => {
    const stats = aggregateMistakes(
      ['g1', 'g2', 'g3'],
      [row('g1', 30, 'blunder', 9000), row('g1', 40, 'mistake', 60000), row('g2', 50, 'blunder', 20000), row('g3', 12, 'inaccuracy', null)],
      [],
      8,
      new Map([['g1', 'B12'], ['g2', 'B18'], ['g3', null]]),
    )
    assert.deepEqual(stats.time_trouble, { blunder: 2, mistake: 0, inaccuracy: 0 })
    assert.equal(stats.clocked_errors, 3)
    const caroKann = stats.by_opening.find((o) => o.name === 'Захист Каро-Канн')!
    assert.equal(caroKann.eco, 'B10–B19')
    assert.equal(caroKann.games, 2) // B12 and B18 merge into one family
  })

  it('recommends time management when a third of clocked errors are in time trouble', () => {
    const recs = buildRecommendations({
      games: 10,
      totals: { blunder: 6, mistake: 4, inaccuracy: 0 },
      time_trouble: { blunder: 4, mistake: 1, inaccuracy: 0 },
      clocked_errors: 10,
      by_phase: {
        opening: { blunder: 0, mistake: 1, inaccuracy: 0 },
        middlegame: { blunder: 2, mistake: 2, inaccuracy: 0 },
        endgame: { blunder: 4, mistake: 1, inaccuracy: 0 },
      },
      by_opening: [],
    })
    const time = recs.find((r) => r.kind === 'time')
    assert.ok(time, JSON.stringify(recs.map((r) => r.kind)))
    assert.match(time.text, /50%/)
  })
})

describe('Clock data through the API', () => {
  async function client(db: SqliteD1) {
    let cookie = ''
    const pending: Promise<unknown>[] = []
    const request = async (path: string, body?: unknown) => {
      const res = await app.request(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      }, { APP_ORIGIN: ORIGIN, DB: db, EVAL_MODE: 'static' }, {
        waitUntil: (p: Promise<unknown>) => pending.push(p),
        passThroughOnException() {},
        props: {},
      })
      const c = res.headers.get('set-cookie')
      if (c) cookie = c.split(';')[0]
      return { status: res.status, body: await res.json() as Record<string, unknown> }
    }
    return { request, settle: () => Promise.all(pending) }
  }

  it('stores clocks and ECO at import, reports time trouble and dedupes by game URL', async () => {
    resetRateLimits()
    const db = new SqliteD1()
    try {
      const { request, settle } = await client(db)
      await request('/api/session', {})
      const imported = await request('/api/games/import', { pgn: CLOCKED, color: 'b' })
      assert.equal(imported.status, 201)
      await settle()

      const row = db.db.prepare('SELECT eco, time_base_ms, meta_parsed FROM game WHERE id = ?').get(imported.body.id) as Record<string, unknown>
      assert.deepEqual({ ...row }, { eco: 'C20', time_base_ms: 180000, meta_parsed: 1 })
      const clocks = db.db.prepare('SELECT clock_ms FROM game_move WHERE game_id = ? ORDER BY half_move').all(imported.body.id) as Array<{ clock_ms: number }>
      assert.deepEqual(clocks.map((c) => c.clock_ms), [181000, 178000, 180000, 40000, 179000, 12000, 178000])

      const stats = (await request('/api/stats/mistakes')).body as { time_trouble: { blunder: number }; clocked_errors: number; by_opening: Array<{ eco: string }> }
      assert.ok(stats.time_trouble.blunder >= 1, JSON.stringify(stats)) // 3...Nf6?? with 12 s left
      assert.ok(stats.clocked_errors >= 1)
      assert.equal(stats.by_opening[0].eco, 'C20–C22')

      // Same chess.com game, different text (no clocks): still a duplicate.
      const again = await request('/api/games/import', { pgn: CLOCKED.replace(/ \{\[%clk [^}]+\}/g, ''), color: 'b' })
      assert.equal(again.status, 409)
      assert.equal(again.body.game_id, imported.body.id)
      const stillClocked = db.db.prepare('SELECT count(*) AS n FROM game_move WHERE game_id = ? AND clock_ms IS NOT NULL').get(imported.body.id) as { n: number }
      assert.equal(stillClocked.n, 7, 'a clock-less copy never strips stored clocks')
    } finally {
      db.close()
    }
  })

  it('enriches a stored clock-less online game when a re-sync brings clocks', async () => {
    resetRateLimits()
    const db = new SqliteD1()
    try {
      const { request, settle } = await client(db)
      await request('/api/session', {})
      const bare = CLOCKED.replace(/ \{\[%clk [^}]+\}/g, '')
      const first = await request('/api/games/import', { pgn: bare, color: 'b' })
      assert.equal(first.status, 201)
      await settle()
      const again = await request('/api/games/import', { pgn: CLOCKED, color: 'b' })
      assert.equal(again.status, 409)
      const clocks = db.db.prepare('SELECT clock_ms FROM game_move WHERE game_id = ? ORDER BY half_move').all(first.body.id) as Array<{ clock_ms: number }>
      assert.deepEqual(clocks.map((c) => c.clock_ms), [181000, 178000, 180000, 40000, 179000, 12000, 178000])
      const game = db.db.prepare('SELECT pgn FROM game WHERE id = ?').get(first.body.id) as { pgn: string }
      assert.ok(game.pgn.includes('[%clk'))
    } finally {
      db.close()
    }
  })

  it('backfills ECO, base time and clocks for games imported before the columns existed', async () => {
    resetRateLimits()
    const db = new SqliteD1()
    try {
      const { request, settle } = await client(db)
      await request('/api/session', {})
      const imported = await request('/api/games/import', { pgn: CLOCKED, color: 'b' })
      await settle()
      db.db.prepare('UPDATE game SET eco = NULL, time_base_ms = NULL, meta_parsed = 0').run()
      db.db.prepare('UPDATE game_move SET clock_ms = NULL').run()
      assert.equal(await backfillPgnMeta(db as unknown as D1Database), 1)
      const row = db.db.prepare('SELECT eco, time_base_ms FROM game WHERE id = ?').get(imported.body.id) as Record<string, unknown>
      assert.deepEqual({ ...row }, { eco: 'C20', time_base_ms: 180000 })
      const last = db.db.prepare('SELECT clock_ms FROM game_move WHERE game_id = ? AND half_move = 6').get(imported.body.id) as { clock_ms: number }
      assert.equal(last.clock_ms, 12000)
      assert.equal(await backfillPgnMeta(db as unknown as D1Database), 0, 'second run has nothing to do')
    } finally {
      db.close()
    }
  })
})
