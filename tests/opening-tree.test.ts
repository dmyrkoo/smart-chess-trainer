import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { zobrist64 } from '../src/shared/zobrist.ts'
import { buildOpeningTree, type TreeRow } from '../src/shared/opening-tree.ts'
import {
  chessdbScoreToCp,
  evaluatePositionAsync,
  fetchChessdbEval,
  fetchChessdbMoves,
} from '../src/shared/eval-adapter.ts'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { backfillZobrist64 } from '../src/worker/db/schema.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'

const fenAfter = (sans: string[]) => {
  const chess = new Chess()
  for (const s of sans) chess.move(s)
  return chess.fen()
}

describe('64-bit Zobrist keys', () => {
  it('returns 16 hex digits, deterministically', () => {
    const key = zobrist64(new Chess().fen())
    assert.match(key, /^[0-9a-f]{16}$/)
    assert.equal(zobrist64(new Chess().fen()), key)
  })

  it('merges transpositions and ignores move counters', () => {
    const a = fenAfter(['Nf3', 'Nf6', 'g3'])
    const b = fenAfter(['g3', 'Nf6', 'Nf3'])
    assert.notEqual(a, b) // FENs differ only in counters
    assert.equal(zobrist64(a), zobrist64(b))
  })

  it('distinguishes side to move, castling rights and a live en-passant square', () => {
    const base = '4k3/8/8/8/8/8/8/R3K2R'
    assert.notEqual(zobrist64(`${base} w KQ - 0 1`), zobrist64(`${base} b KQ - 0 1`))
    assert.notEqual(zobrist64(`${base} w KQ - 0 1`), zobrist64(`${base} w K - 0 1`))
    // Black pawn on d4 can take e3 en passant → ep is part of the key.
    const live = '4k3/8/8/8/3pP3/8/8/4K3'
    assert.notEqual(zobrist64(`${live} b - e3 0 1`), zobrist64(`${live} b - - 0 1`))
    // No black pawn next to e4 → the ep square is dead and ignored (Polyglot rule).
    const dead = '4k3/8/8/8/4P3/8/8/4K3'
    assert.equal(zobrist64(`${dead} b - e3 0 1`), zobrist64(`${dead} b - - 0 1`))
  })

  it('has no collisions over 20 000 distinct random-playout positions', () => {
    let seed = 12345
    const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32)
    const byKey = new Map<string, string>()
    let positions = 0
    while (positions < 20000) {
      const chess = new Chess()
      for (let ply = 0; ply < 60 && !chess.isGameOver(); ply++) {
        const moves = chess.moves()
        chess.move(moves[Math.floor(rand() * moves.length)])
        const norm = chess.fen().split(' ').slice(0, 4).join(' ')
        const key = zobrist64(norm)
        const prev = byKey.get(key)
        if (prev === undefined) {
          byKey.set(key, norm)
          positions++
        } else {
          assert.equal(prev, norm, `collision: ${prev} vs ${norm}`)
        }
      }
    }
  })
})

describe('chessdb.cn adapter', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('converts side-to-move scores to White-POV SCT centipawns', () => {
    assert.equal(chessdbScoreToCp(35, 'w'), 35)
    assert.equal(chessdbScoreToCp(35, 'b'), -35)
    assert.equal(chessdbScoreToCp(29999, 'w'), 9900) // mate in 1
    assert.equal(chessdbScoreToCp(29997, 'b'), -9800) // black mates in 2
    assert.equal(chessdbScoreToCp(-24999, 'w'), -8000) // tablebase loss
  })

  it('parses querypv and returns null for unknown or terminal positions', async () => {
    let url = ''
    globalThis.fetch = (async (input: string) => {
      url = String(input)
      return new Response(JSON.stringify({ status: 'ok', score: -12, depth: 29, pv: ['c7c5', 'g1f3'] }), { status: 200 })
    }) as typeof fetch
    const fen = fenAfter(['e4'])
    const res = await fetchChessdbEval(fen)
    assert.match(url, /chessdb\.cn\/cdb\.php\?action=querypv&board=.+&json=1/)
    assert.deepEqual(res, { score_cp: 12, best_move: 'c7c5', depth: 29, source: 'chessdb' })

    globalThis.fetch = (async () => new Response('{"status":"unknown"}', { status: 200 })) as typeof fetch
    assert.equal(await fetchChessdbEval(fen), null)
    globalThis.fetch = (async () => new Response('{"status":"checkmate"}', { status: 200 })) as typeof fetch
    assert.equal(await fetchChessdbEval(fen), null)
  })

  it('retries dropped connections up to 3 attempts', async () => {
    let calls = 0
    globalThis.fetch = (async () => {
      calls++
      throw new TypeError('offline')
    }) as typeof fetch
    assert.equal(await fetchChessdbEval(new Chess().fen(), 200, 2), null)
    assert.equal(calls, 3)
  })

  it('maps queryall moves and treats "unknown" as an empty list', async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      status: 'ok',
      moves: [
        { uci: 'b8c6', san: 'Nc6', score: -1, rank: 2, note: '! (30-11)', winrate: '1.73' },
        { uci: 'd7d6', san: 'd6', score: -10, rank: 0, note: '? (30-01)', winrate: '1.21' },
      ],
    }), { status: 200 })) as typeof fetch
    const moves = await fetchChessdbMoves(fenAfter(['e4']))
    assert.deepEqual(moves, [
      { uci: 'b8c6', san: 'Nc6', score_cp: 1, note: '!', winrate: 1.73 },
      { uci: 'd7d6', san: 'd6', score_cp: 10, note: '?', winrate: 1.21 },
    ])
    globalThis.fetch = (async () => new Response('{"status":"unknown"}', { status: 200 })) as typeof fetch
    assert.deepEqual(await fetchChessdbMoves(new Chess().fen()), [])
  })

  it('sits between Lichess and Stockfish in the live chain', async () => {
    const hits: string[] = []
    globalThis.fetch = (async (input: string) => {
      const u = String(input)
      if (u.includes('lichess.org')) {
        hits.push('lichess')
        return new Response('{}', { status: 404 })
      }
      if (u.includes('chessdb.cn')) {
        hits.push('chessdb')
        return new Response(JSON.stringify({ status: 'ok', score: 40, depth: 25, pv: ['e2e4'] }), { status: 200 })
      }
      hits.push('stockfish')
      return new Response('{}', { status: 500 })
    }) as typeof fetch
    const res = await evaluatePositionAsync(new Chess().fen(), 1, { timeoutMs: 200, retries: 0 })
    assert.equal(res.source, 'chessdb')
    assert.deepEqual(hits, ['lichess', 'chessdb'])

    hits.length = 0
    const skipped = await evaluatePositionAsync(new Chess().fen(), 1, { timeoutMs: 200, retries: 0, chessdb: false, stockfishUrl: 'none' })
    assert.equal(skipped.source, 'minimax')
    assert.deepEqual(hits, ['lichess'])
  })
})

describe('Opening tree aggregation', () => {
  const row = (game_id: string, san: string, result: string, extra: Partial<TreeRow> = {}): TreeRow => ({
    game_id, uci: san, san, owner_color: 'w', result, category: null, eval_after: null, ...extra,
  })

  it('counts each game once per move with results from the player POV', () => {
    const tree = buildOpeningTree([
      row('g1', 'e4', '1-0', { category: 'good', eval_after: 30 }),
      row('g2', 'e4', '0-1', { category: 'blunder', eval_after: -200 }),
      row('g2', 'e4', '0-1'), // same game passing the position again
      row('g3', 'e4', '1/2-1/2'),
      row('g4', 'd4', '*'),
      row('g5', 'c4', '1-0', { owner_color: 'b' }), // other colour is filtered out
    ], 'w', 'w')
    assert.equal(tree.my_turn, true)
    assert.equal(tree.games, 4)
    const e4 = tree.moves[0]
    assert.equal(e4.san, 'e4')
    assert.deepEqual([e4.games, e4.wins, e4.draws, e4.losses], [3, 1, 1, 1])
    assert.equal(e4.score, 0.5)
    assert.equal(e4.blunders, 1)
    assert.equal(e4.avg_eval, -85)
    assert.equal(tree.moves[1].score, null)
  })

  it("does not count the opponent's errors as the player's", () => {
    const tree = buildOpeningTree([row('g1', 'e5', '1-0', { category: 'blunder' })], 'w', 'b')
    assert.equal(tree.my_turn, false)
    assert.equal(tree.moves[0].blunders, 0)
    assert.equal(tree.moves[0].wins, 1)
  })
})

describe('Opening tree API', () => {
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
    return { res, json: JSON.parse(await res.text()), cookie: setCookie ? setCookie.split(';')[0] : cookie }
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

  it('merges transposed games, scopes to the owner and validates the FEN', async () => {
    const s = await request('', '/api/session', 'POST', {})
    for (const pgn of [
      '[Result "1-0"]\n\n1. Nf3 Nf6 2. g3 d5 3. Bg2 1-0',
      '[Result "0-1"]\n\n1. g3 Nf6 2. Nf3 e6 0-1',
      '[Result "1/2-1/2"]\n\n1. e4 e5 1/2-1/2',
    ]) {
      const r = await request(s.cookie, '/api/games/import', 'POST', { pgn, color: 'w' })
      assert.equal(r.res.status, 201, JSON.stringify(r.json))
    }

    const root = await request(s.cookie, '/api/openings/tree?color=w')
    assert.equal(root.res.status, 200)
    assert.equal(root.json.games, 3)
    assert.equal(root.json.my_turn, true)
    assert.deepEqual(root.json.moves.map((m: { san: string }) => m.san).sort(), ['Nf3', 'e4', 'g3'])

    // After 1.Nf3 Nf6 2.g3 and 1.g3 Nf6 2.Nf3 Black is to move in the same position.
    const fen = fenAfter(['Nf3', 'Nf6', 'g3'])
    const t = await request(s.cookie, `/api/openings/tree?color=w&fen=${encodeURIComponent(fen)}`)
    assert.equal(t.json.games, 2)
    assert.equal(t.json.my_turn, false)
    const bySan = Object.fromEntries(t.json.moves.map((m: { san: string }) => [m.san, m]))
    assert.equal(bySan.d5.wins, 1)
    assert.equal(bySan.e6.losses, 1)

    const black = await request(s.cookie, '/api/openings/tree?color=b')
    assert.equal(black.json.games, 0)

    const other = await request('', '/api/session', 'POST', {})
    assert.equal((await request(other.cookie, '/api/openings/tree?color=w')).json.games, 0)

    const bad = await request(s.cookie, '/api/openings/tree?fen=not-a-fen')
    assert.equal(bad.res.status, 400)
    assert.equal(bad.json.reason, 'invalid_fen')
  })

  it('keeps the chessdb.cn proxy offline in static mode', async () => {
    const s = await request('', '/api/session', 'POST', {})
    const r = await request(s.cookie, '/api/openings/cloud')
    assert.equal(r.res.status, 200)
    assert.deepEqual(r.json, { available: false, reason: 'offline_mode', moves: [] })
  })

  it('backfills zobrist64 for rows created before the column existed', async () => {
    await request('', '/api/session', 'POST', {}) // runs schema initialisation
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -'
    db.db.prepare("INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, status) VALUES ('old', ?, 0, 'pending')").run(fen)
    assert.equal(await backfillZobrist64(db as unknown as D1Database), 1)
    const row = db.db.prepare("SELECT zobrist64 FROM position_eval WHERE position_id = 'old'").get() as { zobrist64: string }
    assert.equal(row.zobrist64, zobrist64(fen))
  })

  it('answers the tree for 1000 games x 40 plies within 3 s', async (t) => {
    const s = await request('', '/api/session', 'POST', {})
    const raw = db.db
    raw.exec('BEGIN')
    const pos = raw.prepare("INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, zobrist64, eval_cp, status) VALUES (?, ?, 0, ?, 0, 'evaluated')")
    const start = new Chess().fen().split(' ').slice(0, 4).join(' ')
    pos.run('p0', start, zobrist64(start))
    for (let p = 1; p < 200; p++) pos.run(`p${p}`, `x${p}`, `k${p}`)
    const game = raw.prepare("INSERT INTO game (id, owner_id, pgn, owner_color, status, move_count, pgn_hash) VALUES (?, ?, ?, 'w', 'complete', 40, ?)")
    const move = raw.prepare('INSERT INTO game_move (id, game_id, half_move, san, uci, position_before_id, position_after_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
    const firsts = [['e4', 'e2e4'], ['d4', 'd2d4'], ['c4', 'c2c4'], ['Nf3', 'g1f3']]
    for (let g = 0; g < 1000; g++) {
      game.run(`g${g}`, s.json.id, `[Result "${['1-0', '0-1', '1/2-1/2'][g % 3]}"]\n\n1. e4 *`, `h${g}`)
      for (let h = 1; h <= 40; h++) {
        const [san, uci] = h === 1 ? firsts[g % 4] : ['a3', 'a2a3']
        move.run(`m${g}_${h}`, `g${g}`, h, san, uci, h === 1 ? 'p0' : `p${(g + h) % 199 + 1}`, `p${(g + h + 1) % 199 + 1}`)
      }
    }
    raw.exec('COMMIT')

    const started = performance.now()
    const r = await request(s.cookie, '/api/openings/tree?color=w')
    const elapsed = performance.now() - started
    assert.equal(r.json.games, 1000)
    assert.equal(r.json.moves.length, 4)
    assert.equal(r.json.moves[0].games, 250)
    assert.ok(elapsed <= 3000, `tree took ${elapsed.toFixed(0)} ms`)
    t.diagnostic(`opening tree over 1000 games x 40 plies: ${elapsed.toFixed(0)} ms`)
  })
})
