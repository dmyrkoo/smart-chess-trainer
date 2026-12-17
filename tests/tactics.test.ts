import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { detectThemes, errorThemes, mainTheme, THEME_UA } from '../src/shared/tactics.ts'
import { aggregateMistakes, type MistakeRow } from '../src/shared/mistake-stats.ts'
import { buildRecommendations } from '../src/shared/recommendations.ts'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { backfillThemes } from '../src/worker/db/schema.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('Tactical motif detection', () => {
  const cases: Array<[string, string, string, string[]]> = [
    ['knight fork with check', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', ['fork']],
    ['absolute pin', '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5', ['pin']],
    ['skewer through the king', 'q3k3/8/8/8/8/8/8/4K2R w - - 0 1', 'h1h8', ['skewer']],
    ['back-rank mate', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a8', ['back-rank', 'mate']],
    ['free piece', '4k3/8/8/3n4/8/1B6/8/4K3 w - - 0 1', 'b3d5', ['hanging']],
    ['discovered attack on the king', '4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1', 'e4c5', ['discovered']],
    ['pawn to the 7th', '4k3/8/4P3/8/8/8/8/4K3 w - - 0 1', 'e6e7', ['promotion']],
    ['quiet development', START, 'g1f3', []],
  ]
  for (const [name, fen, uci, expected] of cases) {
    it(name, () => assert.deepEqual(detectThemes(fen, uci), expected))
  }

  it('is safe on illegal moves and bad input', () => {
    assert.deepEqual(detectThemes(START, 'e2e5'), [])
    assert.deepEqual(detectThemes('not a fen', 'e2e4'), [])
    assert.deepEqual(detectThemes(START, null), [])
    assert.equal(mainTheme(START, 'h2h3'), 'quiet')
  })

  it('has a Ukrainian label for every theme', () => {
    for (const t of ['mate', 'back-rank', 'fork', 'pin', 'skewer', 'discovered', 'hanging', 'promotion', 'quiet'] as const) {
      assert.ok(THEME_UA[t])
    }
  })
})

describe('Error themes: missed vs allowed', () => {
  // After 1.e4 d5 2.Qg4?? Black played 2...Nf6 instead of 2...Bxg4.
  const before = 'rnbqkbnr/ppp1pppp/8/3p4/4P1Q1/8/PPPP1PPP/RNB1KBNR b KQkq -'
  const after = 'rnbqkb1r/ppp1pppp/5n2/3p4/4P1Q1/8/PPPP1PPP/RNB1KBNR w KQkq -'

  it('records the missed motif of the best move and the motif the reply exploits', () => {
    const t = errorThemes('blunder', 'g8f6', before, 'c8g4', after, 'g4f4')
    assert.equal(t.missed, 'hanging')
    assert.equal(t.allowed, 'quiet')
  })

  it('leaves non-errors without themes', () => {
    assert.deepEqual(errorThemes('good', 'g8f6', before, 'c8g4', after, 'g4f4'), { missed: null, allowed: null })
  })
})

describe('Themes in the profile and recommendations', () => {
  const row = (missed: string, allowed: string): MistakeRow => ({
    game_id: 'g1', half_move: 30, category: 'blunder', fen_before: '8/8/8/8/8/8/8/8 w - -', missed_theme: missed, allowed_theme: allowed,
  })

  it('counts missed and allowed motifs separately and keeps quiet errors apart', () => {
    const stats = aggregateMistakes(['g1'], [row('fork', 'quiet'), row('fork', 'pin'), row('quiet', 'fork'), row('quiet', 'quiet')], [])
    assert.deepEqual(stats.by_theme[0], { theme: 'fork', missed: 2, allowed: 1 })
    assert.deepEqual(stats.by_theme[1], { theme: 'pin', missed: 0, allowed: 1 })
    assert.equal(stats.quiet_errors, 1)
  })

  it('recommends puzzles on the most frequent motif', () => {
    const stats = aggregateMistakes(['g1'], [row('fork', 'quiet'), row('fork', 'quiet'), row('quiet', 'fork'), row('quiet', 'quiet')], [])
    const rec = buildRecommendations(stats).find((r) => r.kind === 'theme')
    assert.ok(rec)
    assert.equal(rec.theme, 'fork')
    assert.match(rec.title, /Виделка/)
  })
})

describe('Themes through the API', () => {
  it('tags errors and analysis puzzles, filters puzzles by theme and backfills old rows', async () => {
    resetRateLimits()
    const db = new SqliteD1()
    const pending: Promise<unknown>[] = []
    let cookie = ''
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
      return res.json() as Promise<Record<string, unknown>>
    }
    try {
      await request('/api/session', {})
      await request('/api/games/import', { pgn: '1. e4 d5 2. Qg4 Nf6', color: 'b' })
      await Promise.all(pending)

      const stats = await request('/api/stats/mistakes') as { by_theme: Array<{ theme: string; missed: number }> }
      const hanging = stats.by_theme.find((t) => t.theme === 'hanging')
      assert.ok(hanging && hanging.missed >= 1, JSON.stringify(stats.by_theme))

      const puzzle = db.db.prepare("SELECT theme FROM puzzle WHERE origin = 'analysis'").get() as { theme: string }
      assert.equal(puzzle.theme, 'hanging')
      const byTheme = await request('/api/puzzles/due?theme=hanging') as { items: unknown[] }
      assert.equal(byTheme.items.length, 1)
      const other = await request('/api/puzzles/due?theme=fork') as { items: unknown[] }
      assert.equal(other.items.length, 0)

      db.db.prepare('UPDATE move_classification SET missed_theme = NULL, allowed_theme = NULL').run()
      db.db.prepare("UPDATE puzzle SET theme = NULL WHERE origin = 'analysis'").run()
      assert.ok(await backfillThemes(db as unknown as D1Database) >= 1)
      const filled = db.db.prepare("SELECT count(*) AS n FROM move_classification WHERE category IN ('blunder','mistake','inaccuracy') AND missed_theme IS NULL").get() as { n: number }
      assert.equal(filled.n, 0)
      assert.equal((db.db.prepare("SELECT theme FROM puzzle WHERE origin = 'analysis'").get() as { theme: string }).theme, 'hanging')
    } finally {
      db.close()
    }
  })
})
