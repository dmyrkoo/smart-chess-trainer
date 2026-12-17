import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { fetchLichessCloudEval, LICHESS_RETRIES } from '../src/shared/eval-adapter.ts'
import { buildAnnotatedPgn, formatEval } from '../src/shared/pgn-export.ts'
import { aggregateMistakes, gamePhase } from '../src/shared/mistake-stats.ts'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'

describe('Lichess Cloud Eval retries (spec §7: up to 3 attempts)', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('defaults to 3 attempts', () => {
    assert.equal(LICHESS_RETRIES + 1, 3)
  })

  it('retries dropped connections and succeeds on the third attempt', async () => {
    let calls = 0
    globalThis.fetch = (async () => {
      calls++
      if (calls < 3) throw new TypeError('network connection lost')
      return new Response(JSON.stringify({ depth: 40, pvs: [{ cp: 25, moves: 'e2e4 e7e5' }] }), { status: 200 })
    }) as typeof fetch
    const res = await fetchLichessCloudEval(START, 200, LICHESS_RETRIES)
    assert.equal(calls, 3)
    assert.equal(res?.best_move, 'e2e4')
    assert.equal(res?.source, 'lichess')
  })

  it('gives up after 3 failed attempts and does not retry a 404', async () => {
    let calls = 0
    globalThis.fetch = (async () => {
      calls++
      throw new TypeError('offline')
    }) as typeof fetch
    assert.equal(await fetchLichessCloudEval(START, 200, LICHESS_RETRIES), null)
    assert.equal(calls, 3)

    calls = 0
    globalThis.fetch = (async () => {
      calls++
      return new Response('{}', { status: 404 })
    }) as typeof fetch
    assert.equal(await fetchLichessCloudEval(START, 200, LICHESS_RETRIES), null)
    assert.equal(calls, 1)
  })
})

describe('Annotated PGN export (spec §6.16)', () => {
  it('formats evals like Lichess, including mates', () => {
    assert.equal(formatEval(35), '0.35')
    assert.equal(formatEval(-120), '-1.20')
    assert.equal(formatEval(9800), '#2')
    assert.equal(formatEval(-9900), '#-1')
  })

  it('adds NAG suffixes, Ukrainian comments with the better move and [%eval]', () => {
    const pgn = buildAnnotatedPgn('[White "Я"]\n[Black "Суперник"]\n\n1. e4 e5 2. Qh5 Nc6 *', [
      { half_move: 1, san: 'e4', category: 'book', eval_cp: 30, fen_before: START },
      { half_move: 2, san: 'e5', category: 'book', eval_cp: 25 },
      { half_move: 3, san: 'Qh5', category: 'inaccuracy', eval_cp: -10 },
      {
        half_move: 4,
        san: 'Nc6',
        category: 'blunder',
        eval_cp: 300,
        best_move: 'g7g6',
        fen_before: 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq -',
      },
    ])
    assert.match(pgn, /\[White "Я"\]/)
    assert.match(pgn, /\[Annotator "Smart Chess Trainer"\]/)
    const flat = pgn.replace(/\s+/g, ' ')
    assert.match(flat, /2\. Qh5\?! \{ Неточність\. \[%eval -0\.10\] \}/)
    assert.match(flat, /Nc6\?\? \{ Зівок\. Кращий хід: g6\. \[%eval 3\.00\] \}/)
    assert.match(pgn, /\*\n$/)
    // The exported PGN is valid for chess.js (comments and NAG suffixes parse).
    const chess = new Chess()
    chess.loadPgn(pgn)
    assert.equal(chess.history().length, 4)
  })

  it('numbers a game that starts with Black to move', () => {
    const pgn = buildAnnotatedPgn('[SetUp "1"]\n[FEN "7k/8/8/8/8/8/8/K6R b - - 0 23"]\n\n23... Kg7 24. Rg1+ *', [
      { half_move: 46, san: 'Kg7' },
      { half_move: 47, san: 'Rg1+' },
    ])
    assert.match(pgn, /23\.\.\. Kg7 24\. Rg1\+ \*/)
  })
})

describe('Mistakes dashboard aggregation (spec §6.13)', () => {
  it('classifies the game phase', () => {
    assert.equal(gamePhase(10, START), 'opening')
    assert.equal(gamePhase(40, START), 'middlegame')
    assert.equal(gamePhase(60, '8/5k2/8/3R4/8/2b5/5K2/8 w - -'), 'endgame')
  })

  it('aggregates by type, phase and ECO opening', () => {
    const stats = aggregateMistakes(
      ['g1', 'g2'],
      [
        { game_id: 'g1', half_move: 5, category: 'blunder', fen_before: START },
        { game_id: 'g1', half_move: 41, category: 'mistake', fen_before: START },
        { game_id: 'g2', half_move: 61, category: 'inaccuracy', fen_before: '8/5k2/8/3R4/8/8/5K2/8 w - -' },
        { game_id: 'g2', half_move: 7, category: 'good', fen_before: START },
      ],
      [
        { game_id: 'g1', half_move: 1, san: 'e4' },
        { game_id: 'g1', half_move: 2, san: 'e5' },
        { game_id: 'g1', half_move: 3, san: 'Nf3' },
        { game_id: 'g1', half_move: 4, san: 'Nc6' },
        { game_id: 'g1', half_move: 5, san: 'Bc4' },
        { game_id: 'g2', half_move: 1, san: 'd4' },
      ],
    )
    assert.deepEqual(stats.totals, { blunder: 1, mistake: 1, inaccuracy: 1 })
    assert.deepEqual(stats.by_phase.opening, { blunder: 1, mistake: 0, inaccuracy: 0 })
    assert.deepEqual(stats.by_phase.middlegame, { blunder: 0, mistake: 1, inaccuracy: 0 })
    assert.deepEqual(stats.by_phase.endgame, { blunder: 0, mistake: 0, inaccuracy: 1 })
    assert.equal(stats.games, 2)
    assert.equal(stats.by_opening[0].blunder + stats.by_opening[0].mistake, 2)
    assert.notEqual(stats.by_opening[0].eco, '—')
  })
})

describe('Quick-win API routes', () => {
  let db: SqliteD1
  let env: Record<string, unknown>
  const ctx = { waitUntil: (p: Promise<unknown>) => void p.catch(() => {}), passThroughOnException: () => {}, props: {} }

  async function request(cookie: string, path: string, method = 'GET', body?: unknown) {
    const headers = new Headers({ Origin: ORIGIN })
    if (body !== undefined) headers.set('Content-Type', 'application/json')
    if (cookie) headers.set('Cookie', cookie)
    const res = await app.fetch(
      new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
      env,
      ctx as unknown as ExecutionContext,
    )
    const setCookie = res.headers.get('set-cookie')
    return { res, text: await res.text(), cookie: setCookie ? setCookie.split(';')[0] : cookie }
  }

  async function waitComplete(cookie: string, id: string) {
    for (let i = 0; i < 400; i++) {
      const r = await request(cookie, `/api/games/${id}/status`)
      if (JSON.parse(r.text).status === 'complete') return
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    throw new Error('analysis did not complete')
  }

  beforeEach(() => {
    resetRateLimits()
    db = new SqliteD1()
    env = {
      DB: db,
      APP_ORIGIN: ORIGIN,
      EVAL_MODE: 'static',
      ASSETS: { fetch: () => Promise.resolve(new Response('not found', { status: 404 })) },
    }
  })
  afterEach(() => db.close())

  it('exports an annotated PGN for the owner and 404s for another player', async () => {
    const owner = await request('', '/api/session', 'POST', {})
    const imported = await request(owner.cookie, '/api/games/import', 'POST', {
      pgn: '[White "Я"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#',
      color: 'b',
    })
    const id = JSON.parse(imported.text).id as string
    await waitComplete(owner.cookie, id)

    const exp = await request(owner.cookie, `/api/games/${id}/export`)
    assert.equal(exp.res.status, 200)
    assert.match(exp.res.headers.get('content-type') ?? '', /application\/x-chess-pgn/)
    assert.match(exp.res.headers.get('content-disposition') ?? '', /attachment; filename="sct-game-/)
    assert.match(exp.text, /\[Annotator "Smart Chess Trainer"\]/)
    assert.match(exp.text, /\[%eval /)
    assert.match(exp.text, /\?\?|\?!|\?/)
    const chess = new Chess()
    chess.loadPgn(exp.text)
    assert.equal(chess.history().length, 7)

    const stranger = await request('', '/api/session', 'POST', {})
    const denied = await request(stranger.cookie, `/api/games/${id}/export`)
    assert.equal(denied.res.status, 404)
  })

  it('returns the player own mistake stats only', async () => {
    const s = await request('', '/api/session', 'POST', {})
    const empty = JSON.parse((await request(s.cookie, '/api/stats/mistakes')).text)
    assert.equal(empty.games, 0)

    const imported = await request(s.cookie, '/api/games/import', 'POST', {
      pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#',
      color: 'b',
    })
    await waitComplete(s.cookie, JSON.parse(imported.text).id)
    const stats = JSON.parse((await request(s.cookie, '/api/stats/mistakes')).text)
    assert.equal(stats.games, 1)
    // Black's 3...Nf6?? allows mate: Black's own blunder must be counted.
    assert.ok(stats.totals.blunder >= 1, JSON.stringify(stats.totals))
    assert.equal(stats.by_opening.length, 1)

    const other = await request('', '/api/session', 'POST', {})
    assert.equal(JSON.parse((await request(other.cookie, '/api/stats/mistakes')).text).games, 0)
  })
})

describe('Mistakes dashboard at scale (spec §7: 1000+ games, dashboard <= 3 s)', () => {
  it('aggregates 1000 games x 40 plies in under 3 s', async (t) => {
    resetRateLimits()
    const db = new SqliteD1()
    const env = {
      DB: db,
      APP_ORIGIN: ORIGIN,
      EVAL_MODE: 'static',
      ASSETS: { fetch: () => Promise.resolve(new Response('not found', { status: 404 })) },
    }
    const ctx = { waitUntil: (p: Promise<unknown>) => void p.catch(() => {}), passThroughOnException: () => {}, props: {} }
    const call = async (path: string, cookie = '', method = 'GET', body?: unknown) => {
      const headers = new Headers({ Origin: ORIGIN })
      if (body !== undefined) headers.set('Content-Type', 'application/json')
      if (cookie) headers.set('Cookie', cookie)
      return app.fetch(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, ctx as unknown as ExecutionContext)
    }
    try {
      const session = await call('/api/session', '', 'POST', {})
      const cookie = session.headers.get('set-cookie')!.split(';')[0]
      const ownerId = ((await session.json()) as { id: string }).id

      const raw = db.db
      raw.exec('BEGIN')
      const pos = raw.prepare("INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, eval_cp, status) VALUES (?, ?, 0, 0, 'evaluated')")
      for (let p = 0; p < 200; p++) pos.run(`p${p}`, `${START} ${p}`)
      const game = raw.prepare("INSERT INTO game (id, owner_id, pgn, owner_color, status, move_count, pgn_hash) VALUES (?, ?, '1. e4 *', ?, 'complete', 40, ?)")
      const move = raw.prepare('INSERT INTO game_move (id, game_id, half_move, san, uci, position_before_id, position_after_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
      const cls = raw.prepare('INSERT INTO move_classification (id, game_move_id, category, eval_loss) VALUES (?, ?, ?, ?)')
      const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']
      const cats = ['good', 'inaccuracy', 'good', 'mistake', 'excellent', 'blunder', 'good', 'good']
      for (let g = 0; g < 1000; g++) {
        game.run(`g${g}`, ownerId, g % 2 ? 'b' : 'w', `h${g}`)
        for (let h = 1; h <= 40; h++) {
          const id = `m${g}_${h}`
          move.run(id, `g${g}`, h, sans[(h - 1) % sans.length], 'e2e4', `p${(g + h) % 200}`, `p${(g + h + 1) % 200}`)
          cls.run(`c${g}_${h}`, id, cats[(g + h) % cats.length], 80)
        }
      }
      raw.exec('COMMIT')

      const started = performance.now()
      const res = await call('/api/stats/mistakes', cookie)
      const elapsed = performance.now() - started
      assert.equal(res.status, 200)
      const stats = (await res.json()) as { games: number; totals: Record<string, number> }
      assert.equal(stats.games, 1000)
      assert.ok(stats.totals.blunder > 0 && stats.totals.mistake > 0 && stats.totals.inaccuracy > 0)
      assert.ok(elapsed <= 3000, `stats over 1000 games took ${elapsed.toFixed(0)} ms (> 3000 ms)`)
      t.diagnostic(`mistake stats over 1000 games x 40 plies: ${elapsed.toFixed(0)} ms`)
    } finally {
      db.close()
    }
  })
})
