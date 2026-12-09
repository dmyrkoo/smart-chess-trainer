import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { fetchMastersPosition, findNovelties, type MastersPosition } from '../src/shared/masters.ts'
import type { CloudMove } from '../src/shared/eval-adapter.ts'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { resetOpeningCaches } from '../src/worker/routes/openings.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'
const ITALIAN = (() => {
  const c = new Chess()
  for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']) c.move(m)
  return c.fen()
})()

const explorerJson = {
  white: 900, draws: 600, black: 500,
  opening: { eco: 'C50', name: 'Italian Game: Giuoco Piano' },
  moves: [
    { uci: 'c2c3', san: 'c3', white: 500, draws: 300, black: 200, averageRating: 2500 },
    { uci: 'e1h1', san: 'O-O', white: 300, draws: 250, black: 250, averageRating: 2480 }, // king-takes-rook castling
    { uci: 'd2d3', san: 'd3', white: 100, draws: 50, black: 50, averageRating: 2450 },
  ],
}

const cloud = (moves: Array<[string, string, number, string]>): CloudMove[] =>
  moves.map(([uci, san, score_cp, note]) => ({ uci, san, score_cp, note, winrate: null }))

describe('Lichess masters explorer adapter', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('parses totals, opening and moves, sending a User-Agent', async () => {
    let url = ''
    let ua: string | null = null
    globalThis.fetch = (async (input: string, init?: RequestInit) => {
      url = String(input)
      ua = new Headers(init?.headers).get('User-Agent')
      return Response.json(explorerJson)
    }) as typeof fetch
    const pos = await fetchMastersPosition(ITALIAN)
    assert.match(url, /^https:\/\/explorer\.lichess\.org\/masters\?fen=.+&moves=30&topGames=0$/)
    assert.ok(ua)
    assert.equal(pos?.total, 2000)
    assert.deepEqual(pos?.opening, { eco: 'C50', name: 'Italian Game: Giuoco Piano' })
    assert.deepEqual(pos?.moves[0], { uci: 'c2c3', san: 'c3', white: 500, draws: 300, black: 200, games: 1000, average_rating: 2500 })
  })

  it('returns null on 4xx at once and after 3 failed attempts on network errors', async () => {
    let calls = 0
    globalThis.fetch = (async () => {
      calls++
      return new Response('', { status: 404 })
    }) as typeof fetch
    assert.equal(await fetchMastersPosition(ITALIAN), null)
    assert.equal(calls, 1)
    calls = 0
    globalThis.fetch = (async () => {
      calls++
      throw new TypeError('offline')
    }) as typeof fetch
    assert.equal(await fetchMastersPosition(ITALIAN, 100, 2), null)
    assert.equal(calls, 3)
  })
})

describe('Novelty finder', () => {
  const masters: MastersPosition = {
    total: 2000, white: 900, draws: 600, black: 500, opening: null,
    moves: [
      { uci: 'c2c3', san: 'c3', games: 1000, white: 500, draws: 300, black: 200, average_rating: null },
      { uci: 'e1h1', san: 'O-O', games: 800, white: 300, draws: 250, black: 250, average_rating: null },
      { uci: 'd2d3', san: 'd3', games: 60, white: 30, draws: 15, black: 15, average_rating: null },
    ],
  }

  it('matches castling by SAN (explorer e1h1 vs chessdb.cn e1g1) and finds rare and new moves', () => {
    const found = findNovelties(cloud([
      ['c2c3', 'c3', 30, '!'],
      ['e1g1', 'O-O', 28, '!'],
      ['d2d3', 'd3', 25, '!'],
      ['b2b4', 'b4', 20, '!'],
      ['h2h3', 'h3', 29, ''], // good score but no chessdb.cn mark: ignored
      ['a2a4', 'a4', -40, '!'], // 70 cp worse: ignored
    ]), masters, 'w')
    assert.deepEqual(found.map((n) => [n.san, n.kind]), [['d3', 'rare'], ['b4', 'novelty']])
    assert.equal(found[0].masters_share, 0.03)
    assert.equal(found[1].loss_cp, 10)
  })

  it('needs a well-trodden position to call an unplayed move a novelty', () => {
    const quiet = { ...masters, total: 20, moves: [] }
    assert.deepEqual(findNovelties(cloud([['b2b4', 'b4', 20, '!']]), quiet, 'w'), [])
  })

  it('judges the loss from the side to move', () => {
    // Black to move: lower White-POV scores are better for Black.
    const found = findNovelties(cloud([['a7a6', 'a6', -30, '!'], ['b7b5', 'b5', -10, '!']]), { ...masters, moves: [] }, 'b')
    assert.deepEqual(found.map((n) => [n.san, n.loss_cp]), [['a6', 0], ['b5', 20]])
  })
})

describe('Masters API', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  async function session(evalMode: string) {
    resetRateLimits()
    resetOpeningCaches()
    const db = new SqliteD1()
    let cookie = ''
    const request = async (path: string, body?: unknown) => {
      const res = await app.request(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      }, { APP_ORIGIN: ORIGIN, DB: db, EVAL_MODE: evalMode }, { waitUntil() {}, passThroughOnException() {}, props: {} })
      const c = res.headers.get('set-cookie')
      if (c) cookie = c.split(';')[0]
      return { status: res.status, body: await res.json() as Record<string, any> }
    }
    await request('/api/session', {})
    return { db, request }
  }

  it('stays offline in static mode and validates the FEN', async () => {
    const { db, request } = await session('static')
    try {
      const r = await request('/api/openings/masters')
      assert.deepEqual([r.body.available, r.body.reason], [false, 'offline_mode'])
      assert.equal((await request('/api/openings/masters?fen=bad')).status, 400)
    } finally {
      db.close()
    }
  })

  it('combines masters statistics with chessdb.cn into novelties and caches both', async () => {
    const hits: string[] = []
    globalThis.fetch = (async (input: string) => {
      const url = String(input)
      if (url.includes('explorer.lichess.org')) {
        hits.push('masters')
        return Response.json(explorerJson)
      }
      if (url.includes('chessdb.cn')) {
        hits.push('chessdb')
        return Response.json({ status: 'ok', moves: [
          { uci: 'c2c3', san: 'c3', score: 30, note: '! (30-10)' },
          { uci: 'e1g1', san: 'O-O', score: 28, note: '! (30-11)' },
          { uci: 'b2b4', san: 'b4', score: 22, note: '! (29-05)' },
        ] })
      }
      return new Response('', { status: 404 })
    }) as typeof fetch
    const { db, request } = await session('live')
    try {
      const fen = encodeURIComponent(ITALIAN)
      const r = await request(`/api/openings/masters?fen=${fen}`)
      assert.equal(r.status, 200)
      assert.equal(r.body.available, true)
      assert.equal(r.body.total, 2000)
      assert.deepEqual(r.body.novelties.map((n: any) => [n.san, n.kind]), [['b4', 'novelty']])
      await request(`/api/openings/masters?fen=${fen}`)
      await request(`/api/openings/cloud?fen=${fen}`)
      assert.deepEqual(hits, ['masters', 'chessdb'], 'later calls come from the caches')
    } finally {
      db.close()
    }
  })
})
