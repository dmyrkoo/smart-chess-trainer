/**
 * Q-04 benchmark: Zobrist opening-tree lookup over 10 000 games × 40 plies.
 *
 * Hermetic on purpose: in-memory `SqliteD1`, `EVAL_MODE=static`, no network.
 * Run with `npm run bench:q04` (kept out of `npm test` because it is slow).
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { cpus, platform, release } from 'node:os'
import { mkdirSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { zobrist64 } from '../src/shared/zobrist.ts'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'
const GAMES = 10_000
const PLIES = 40
const UNIQUE_POSITIONS = 2_000
const RUNS = 20
const BUDGET_MS = 100

const START_FEN = new Chess().fen()
const normalizeFen = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
const fenAfter = (sans: string[]) => {
  const chess = new Chess()
  for (const san of sans) chess.move(san)
  return chess.fen()
}

interface Weighted {
  san: string
  uci: string
  pct: number
}

// Realistic first-move mix: e4 40 %, d4 30 %, c4 12 %, Nf3 10 %, g3 5 %, b3 3 %.
const FIRST_MOVES: Weighted[] = [
  { san: 'e4', uci: 'e2e4', pct: 40 },
  { san: 'd4', uci: 'd2d4', pct: 30 },
  { san: 'c4', uci: 'c2c4', pct: 12 },
  { san: 'Nf3', uci: 'g1f3', pct: 10 },
  { san: 'g3', uci: 'g2g3', pct: 5 },
  { san: 'b3', uci: 'b2b3', pct: 3 },
]

// Popular continuations, used for every ply after the first one.
const REPLIES: Weighted[] = [
  { san: 'e5', uci: 'e7e5', pct: 25 },
  { san: 'c5', uci: 'c7c5', pct: 20 },
  { san: 'e6', uci: 'e7e6', pct: 15 },
  { san: 'c6', uci: 'c7c6', pct: 12 },
  { san: 'd5', uci: 'd7d5', pct: 10 },
  { san: 'Nf6', uci: 'g8f6', pct: 10 },
  { san: 'd6', uci: 'd7d6', pct: 8 },
]

const RESULTS = [
  { value: '1-0', pct: 45 },
  { value: '0-1', pct: 30 },
  { value: '1/2-1/2', pct: 25 },
]

/** Seeded PRNG (same LCG as the existing opening-tree test). */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0
    return state / 2 ** 32
  }
}

function pickWeighted<T extends { pct: number }>(items: T[], rand: () => number): T {
  const roll = rand() * 100
  let acc = 0
  for (const item of items) {
    acc += item.pct
    if (roll < acc) return item
  }
  return items[items.length - 1]
}

function hex64(rand: () => number): string {
  const hi = Math.floor(rand() * 2 ** 32) >>> 0
  const lo = Math.floor(rand() * 2 ** 32) >>> 0
  return hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0')
}

/**
 * Layer 0 is the start position, layer 1 the six first moves, layers 2..40 hold
 * the rest of the 2000 unique positions. Every game picks one node per layer,
 * so positions are shared between thousands of games (transposition-like data).
 */
function buildLayers(): string[][] {
  const layers: string[][] = [['p0'], FIRST_MOVES.map((_, i) => `p1_${i}`)]
  const remaining = UNIQUE_POSITIONS - 1 - FIRST_MOVES.length
  const depth = PLIES - 1
  const base = Math.floor(remaining / depth)
  let extra = remaining % depth
  for (let h = 2; h <= PLIES; h++) {
    const size = base + (extra > 0 ? 1 : 0)
    if (extra > 0) extra--
    layers.push(Array.from({ length: size }, (_, i) => `p${h}_${i}`))
  }
  return layers
}

interface TreeJson {
  color: 'w' | 'b'
  my_turn: boolean
  games: number
  moves: Array<{ uci: string; san: string; games: number; wins: number; draws: number; losses: number }>
}

interface Timing {
  runs: number
  p50: number
  p95: number
  max: number
  last: TreeJson
}

interface QueryResult {
  label: string
  color: 'w' | 'b'
  timing: Timing
}

const fmt = (ms: number) => `${ms.toFixed(1)} ms`

describe('Q-04 opening tree benchmark (10 000 games)', () => {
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

  /** 1 warm-up + RUNS timed requests; nearest-rank p50/p95. */
  async function measure(cookie: string, path: string): Promise<Timing> {
    const warm = await request(cookie, path)
    assert.equal(warm.res.status, 200, JSON.stringify(warm.json))

    const samples: number[] = []
    let last = warm.json as TreeJson
    for (let i = 0; i < RUNS; i++) {
      const started = performance.now()
      const r = await request(cookie, path)
      samples.push(performance.now() - started)
      assert.equal(r.res.status, 200, JSON.stringify(r.json))
      last = r.json as TreeJson
    }

    const sorted = [...samples].sort((a, b) => a - b)
    const at = (p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))]
    return { runs: RUNS, p50: at(0.5), p95: at(0.95), max: sorted[sorted.length - 1], last }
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

  it('answers the tree for 10 000 games x 40 plies', async (t) => {
    const session = await request('', '/api/session', 'POST', {})
    assert.equal(session.res.status, 200, JSON.stringify(session.json))
    const ownerId = (session.json as { id: string }).id
    assert.ok(ownerId)

    const rand = seededRandom(20261202)
    const layers = buildLayers()
    assert.equal(layers.reduce((sum, layer) => sum + layer.length, 0), UNIQUE_POSITIONS)

    const firstFens = FIRST_MOVES.map((m) => normalizeFen(fenAfter([m.san])))
    const ownerTotals: Record<'w' | 'b', number> = { w: 0, b: 0 }
    const firstTotals: Record<'w' | 'b', Record<string, number>> = {
      w: Object.fromEntries(FIRST_MOVES.map((m) => [m.uci, 0])),
      b: Object.fromEntries(FIRST_MOVES.map((m) => [m.uci, 0])),
    }

    const raw = db.db
    const insertPos = raw.prepare(
      "INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, zobrist64, eval_cp, status) VALUES (?, ?, 0, ?, ?, 'evaluated')",
    )
    const insertGame = raw.prepare(
      "INSERT INTO game (id, owner_id, pgn, owner_color, status, move_count, pgn_hash) VALUES (?, ?, ?, ?, 'complete', ?, ?)",
    )
    const insertMove = raw.prepare(
      'INSERT INTO game_move (id, game_id, half_move, san, uci, position_before_id, position_after_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )

    const insertStarted = performance.now()
    raw.exec('BEGIN')
    try {
      insertPos.run('p0', normalizeFen(START_FEN), zobrist64(normalizeFen(START_FEN)), 0)
      FIRST_MOVES.forEach((move, i) => {
        insertPos.run(`p1_${i}`, firstFens[i], zobrist64(firstFens[i]), 0)
      })
      for (let h = 2; h <= PLIES; h++) {
        layers[h].forEach((id, i) => {
          insertPos.run(id, `bench/layer${h}/node${i} w - -`, hex64(rand), Math.round((rand() - 0.5) * 200))
        })
      }

      for (let g = 0; g < GAMES; g++) {
        const color: 'w' | 'b' = rand() < 0.6 ? 'w' : 'b'
        ownerTotals[color]++
        const first = pickWeighted(FIRST_MOVES, rand)
        firstTotals[color][first.uci]++
        const result = pickWeighted(RESULTS, rand).value
        insertGame.run(`g${g}`, ownerId, `[Result "${result}"]\n\n1. ${first.san} *`, color, PLIES, `h${g}`)

        let before = 'p0'
        for (let h = 1; h <= PLIES; h++) {
          const move = h === 1 ? first : pickWeighted(REPLIES, rand)
          const after = h === 1 ? layers[1][FIRST_MOVES.indexOf(first)] : layers[h][Math.floor(rand() * layers[h].length)]
          insertMove.run(`m${g}_${h}`, `g${g}`, h, move.san, move.uci, before, after)
          before = after
        }
      }
      raw.exec('COMMIT')
    } catch (err) {
      raw.exec('ROLLBACK')
      throw err
    }
    const insertMs = performance.now() - insertStarted

    const stored = raw
      .prepare(
        'SELECT (SELECT COUNT(*) FROM game) AS games, (SELECT COUNT(*) FROM game_move) AS moves, (SELECT COUNT(*) FROM position_eval) AS positions',
      )
      .get() as { games: number; moves: number; positions: number }
    assert.equal(stored.games, GAMES)
    assert.equal(stored.moves, GAMES * PLIES)
    assert.equal(stored.positions, UNIQUE_POSITIONS)

    const pages = raw.prepare('PRAGMA page_count').get() as { page_count: number }
    const pageSize = raw.prepare('PRAGMA page_size').get() as { page_size: number }
    const dbBytes = pages.page_count * pageSize.page_size

    const afterE4 = normalizeFen(fenAfter(['e4']))
    const queries = [
      { label: 'root, color=w', color: 'w' as const, path: '/api/openings/tree?color=w' },
      { label: 'root, color=b', color: 'b' as const, path: '/api/openings/tree?color=b' },
      {
        label: 'after 1.e4, color=w',
        color: 'w' as const,
        path: `/api/openings/tree?color=w&fen=${encodeURIComponent(afterE4)}`,
      },
      {
        label: 'after 1.e4, color=b',
        color: 'b' as const,
        path: `/api/openings/tree?color=b&fen=${encodeURIComponent(afterE4)}`,
      },
    ]

    const results: QueryResult[] = []
    for (const q of queries) {
      results.push({ ...q, timing: await measure(session.cookie, q.path) })
    }
    const [rootW, rootB, e4W, e4B] = results

    // Root: every game of the requested colour appears exactly once.
    for (const r of [rootW, rootB]) {
      const tree = r.timing.last
      assert.equal(tree.games, ownerTotals[r.color], `${r.label}: games`)
      assert.equal(tree.moves.length, FIRST_MOVES.length, `${r.label}: first moves`)
      assert.equal(tree.moves.reduce((sum, m) => sum + m.games, 0), tree.games, `${r.label}: sum of moves`)
      for (const m of tree.moves) assert.equal(m.games, firstTotals[r.color][m.uci], `${r.label}: ${m.uci}`)
    }
    assert.equal(rootW.timing.last.my_turn, true)
    assert.equal(rootB.timing.last.my_turn, false)

    // Transition: after 1.e4 only games that started with e4 are in the tree.
    assert.equal(e4W.timing.last.games, firstTotals.w['e2e4'])
    assert.equal(e4B.timing.last.games, firstTotals.b['e2e4'])
    assert.equal(e4W.timing.last.moves.reduce((sum, m) => sum + m.games, 0), e4W.timing.last.games)
    assert.equal(e4W.timing.last.my_turn, false)
    assert.equal(e4B.timing.last.my_turn, true)

    const allPass = results.every((r) => r.timing.p95 <= BUDGET_MS)
    const date = new Date().toISOString().slice(0, 10)
    const cpu = cpus()[0]?.model?.trim() ?? 'unknown CPU'
    const rows = results
      .map((r) => {
        const timing = r.timing
        return `| ${r.label} | ${timing.last.games} | ${fmt(timing.p50)} | ${fmt(timing.p95)} | ${fmt(timing.max)} | ${timing.p95 <= BUDGET_MS ? 'так' : 'ні'} |`
      })
      .join('\n')

    const report = `# Q-04 — opening tree over 10 000 games (${date})

Command: \`npm run bench:q04\`. Hermetic \`node --test\` benchmark: in-memory \`SqliteD1\`, \`EVAL_MODE=static\`, no network. One guest session, ${GAMES} games × ${PLIES} plies inserted in a single transaction, then \`GET /api/openings/tree\` through \`app.fetch\` (1 warm-up + ${RUNS} timed runs; nearest-rank p50/p95).

| Query | Games in tree | p50 | p95 | max | ≤ 100 ms (p95) |
|---|---|---|---|---|---|
${rows}

Verdict ≤ 100 ms: **${allPass ? 'так' : 'ні'}**.

Data: ${stored.games} games (${ownerTotals.w} \`w\` owners / ${ownerTotals.b} \`b\` owners), ${stored.moves} \`game_move\` rows, ${stored.positions} unique \`position_eval\` rows, 6 weighted first moves (e4 40 %, d4 30 %, c4 12 %, Nf3 10 %, g3 5 %, b3 3 %), results 1-0 / 0-1 / 1/2-1/2 = 45 / 30 / 25 %. Insert: ${(insertMs / 1000).toFixed(1)} s. Database ≈ ${(dbBytes / 1024 / 1024).toFixed(1)} MB (in-memory pages).

Environment: ${cpu}, Node ${process.version}, ${platform()} ${release()} (${new Date().toISOString()}).
`
    mkdirSync(new URL('../docs/bench/', import.meta.url), { recursive: true })
    writeFileSync(new URL('../docs/bench/q04-opening-tree.md', import.meta.url), report)

    t.diagnostic(`insert: ${stored.games} games × ${PLIES} = ${stored.moves} rows in ${(insertMs / 1000).toFixed(1)} s`)
    for (const r of results) {
      t.diagnostic(`${r.label}: p50 ${fmt(r.timing.p50)} · p95 ${fmt(r.timing.p95)} · max ${fmt(r.timing.max)}`)
      if (r.timing.p95 > BUDGET_MS) t.diagnostic(`Q-04 FAIL: ${r.label} p95 ${fmt(r.timing.p95)} > ${BUDGET_MS} ms`)
    }
    if (allPass) t.diagnostic(`Q-04 PASS: every p95 ≤ ${BUDGET_MS} ms`)
    t.diagnostic('report: docs/bench/q04-opening-tree.md')
  })
})
