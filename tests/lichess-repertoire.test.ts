import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import {
  colorOf,
  fetchLichessUserGames,
  isLichessUsername,
  isStandardGame,
  parseScoutGames,
  SCT_USER_AGENT,
  summarizeScoutOpenings,
} from '../src/shared/lichess-games.ts'
import { zobrist64 } from '../src/shared/zobrist.ts'
import { fetchChessComUserGames } from '../src/shared/chesscom-games.ts'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { resetScoutCache } from '../src/worker/routes/lichess.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'

const game = (white: string, black: string, result: string, moves: string, extra = '') =>
  `[Event "rated blitz game"]\n[Site "https://lichess.org/${white}-${black}"]\n[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n${extra}\n${moves} ${result}\n`

const LICHESS_PGN = [
  game('Hero', 'rival1', '1-0', '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6'),
  game('rival2', 'hero', '1-0', '1. e4 c5 2. Nf3 d6'),
  game('Hero', 'rival3', '0-1', '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6'),
  game('Hero', 'rival4', '1-0', '1. b3 e5', '[Variant "Chess960"]'),
].join('\n')

describe('Lichess games helpers', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('validates usernames and reads the player colour and variant from tags', () => {
    assert.ok(isLichessUsername('thibault'))
    assert.ok(isLichessUsername('Some_User-1'))
    assert.ok(!isLichessUsername('a'))
    assert.ok(!isLichessUsername('bad name'))
    assert.ok(!isLichessUsername('../admin'))
    assert.equal(colorOf(game('Hero', 'x', '*', '1. e4'), 'hero'), 'w')
    assert.equal(colorOf(game('x', 'HERO', '*', '1. e4'), 'hero'), 'b')
    assert.equal(colorOf(game('x', 'y', '*', '1. e4'), 'hero'), null)
    assert.ok(isStandardGame(game('a', 'b', '*', '1. e4', '[Variant "Standard"]')))
    assert.ok(!isStandardGame(game('a', 'b', '*', '1. e4', '[Variant "Chess960"]')))
  })

  it('requests PGN with a User-Agent and the colour filter, and maps errors', async () => {
    let seen: { url: string; ua: string | null } | null = null
    globalThis.fetch = (async (input: string, init?: RequestInit) => {
      seen = { url: String(input), ua: new Headers(init?.headers).get('User-Agent') }
      return new Response(LICHESS_PGN, { status: 200 })
    }) as typeof fetch
    const ok = await fetchLichessUserGames('Hero', { max: 500, color: 'b' })
    assert.ok('pgn' in ok)
    assert.match(seen!.url, /^https:\/\/lichess\.org\/api\/games\/user\/Hero\?/)
    assert.match(seen!.url, /max=200/) // clamped
    assert.match(seen!.url, /color=black/)
    assert.equal(seen!.ua, SCT_USER_AGENT)

    globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch
    assert.deepEqual(await fetchLichessUserGames('ghost'), { error: 'not_found' })
    globalThis.fetch = (async () => new Response('', { status: 429 })) as typeof fetch
    assert.deepEqual(await fetchLichessUserGames('busy'), { error: 'rate_limited' })

    let calls = 0
    globalThis.fetch = (async () => {
      calls++
      throw new TypeError('offline')
    }) as typeof fetch
    assert.deepEqual(await fetchLichessUserGames('x1', { retries: 2, timeoutMs: 100 }), { error: 'unreachable' })
    assert.equal(calls, 3)
  })

  it('parses scouting games with Zobrist keys and summarises openings', () => {
    const games = parseScoutGames(LICHESS_PGN, 'hero')
    assert.equal(games.length, 3) // Chess960 skipped
    assert.equal(games[0].plies[0].key, zobrist64(new Chess().fen()))
    assert.equal(games[0].plies[0].uci, 'e2e4')
    const white = summarizeScoutOpenings(games, 'w')
    assert.equal(white.length, 2)
    const ruy = white.find((o) => o.eco === 'C70')!
    assert.equal(ruy.games, 1)
    assert.equal(ruy.score, 1)
    assert.equal(summarizeScoutOpenings(games, 'b')[0].score, 0) // hero lost with Black
  })
})

describe('chess.com Published-Data API', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  const month = (date: string, n: number, extra = '') =>
    Array.from({ length: n }, (_, i) => [
      '[Event "Live Chess"]', '[Site "Chess.com"]', '[White "SamplePlayer"]', `[Black "opp${i}"]`, '[Result "1-0"]',
      `[UTCDate "${date}"]`, `[UTCTime "1${i}:00:00"]`, extra,
      '1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:03:00]} 1-0', '',
    ].join('\n')).join('\n')

  it('reads the newest monthly archives first, skips variants and keeps the newest games', async () => {
    const urls: string[] = []
    globalThis.fetch = (async (input: string, init?: RequestInit) => {
      const url = String(input)
      urls.push(url)
      assert.ok(new Headers(init?.headers).get('User-Agent'))
      if (url.endsWith('/games/archives')) {
        return Response.json({ archives: [
          'https://api.chess.com/pub/player/sampleplayer/games/2026/09',
          'https://api.chess.com/pub/player/sampleplayer/games/2026/10',
          'https://api.chess.com/pub/player/sampleplayer/games/2026/11',
        ] })
      }
      if (url.endsWith('/2026/11/pgn')) return new Response(month('2026.11.30', 2) + '\n' + month('2026.11.29', 1, '[Variant "Chess960"]'))
      if (url.endsWith('/2026/10/pgn')) return new Response(month('2026.10.15', 3))
      return new Response('', { status: 404 })
    }) as typeof fetch

    const res = await fetchChessComUserGames('SamplePlayer', { max: 4 })
    assert.ok('pgn' in res)
    assert.equal(urls[0], 'https://api.chess.com/pub/player/sampleplayer/games/archives')
    assert.equal(urls[1], 'https://api.chess.com/pub/player/sampleplayer/games/2026/11/pgn')
    assert.ok(!urls.some((u) => u.includes('2026/09')), 'stops once enough games are collected')
    const dates = [...res.pgn.matchAll(/UTCDate "([^"]+)"/g)].map((m) => m[1])
    assert.deepEqual(dates, ['2026.11.30', '2026.11.30', '2026.10.15', '2026.10.15'])
    assert.ok(!res.pgn.includes('Chess960'))
  })

  it('maps a missing player to not_found', async () => {
    globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch
    assert.deepEqual(await fetchChessComUserGames('ghost'), { error: 'not_found' })
  })
})

describe('Lichess, scouting and repertoire API', () => {
  let db: SqliteD1
  let env: Record<string, unknown>
  const realFetch = globalThis.fetch
  let lichessCalls = 0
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
    const text = await res.text()
    return { res, json: text ? JSON.parse(text) : null, cookie: setCookie ? setCookie.split(';')[0] : cookie }
  }

  beforeEach(() => {
    resetRateLimits()
    resetScoutCache()
    lichessCalls = 0
    db = new SqliteD1()
    env = {
      DB: db,
      APP_ORIGIN: ORIGIN,
      EVAL_MODE: 'static',
      ASSETS: { fetch: () => Promise.resolve(new Response('not found', { status: 404 })) },
    }
    globalThis.fetch = (async (input: string) => {
      const url = String(input)
      if (url.includes('/api/games/user/ghost')) return new Response('', { status: 404 })
      if (url.includes('/api/games/user/')) {
        lichessCalls++
        return new Response(LICHESS_PGN, { status: 200 })
      }
      return new Response('', { status: 404 })
    }) as typeof fetch
  })
  afterEach(() => {
    globalThis.fetch = realFetch
    db.close()
  })

  it('imports own Lichess games with colours from the tags and dedupes', async () => {
    const s = await request('', '/api/session', 'POST', {})
    const bad = await request(s.cookie, '/api/lichess/import', 'POST', { username: 'no spaces allowed' })
    assert.equal(bad.res.status, 400)

    const r = await request(s.cookie, '/api/lichess/import', 'POST', { username: 'hero', max: 10 })
    assert.equal(r.res.status, 200, JSON.stringify(r.json))
    assert.deepEqual([r.json.imported_count, r.json.duplicates_count, r.json.skipped_count], [3, 0, 1])
    const list = await request(s.cookie, '/api/games?limit=50')
    const colors = list.json.items.map((g: { owner_color: string }) => g.owner_color).sort()
    assert.deepEqual(colors, ['b', 'w', 'w'])

    const again = await request(s.cookie, '/api/lichess/import', 'POST', { username: 'hero' })
    assert.equal(again.json.duplicates_count, 3)

    // 3 imports per minute: the 4th is refused before Lichess is called.
    assert.equal((await request(s.cookie, '/api/lichess/import', 'POST', { username: 'hero' })).res.status, 429)
    resetRateLimits()
    const ghost = await request(s.cookie, '/api/lichess/import', 'POST', { username: 'ghost' })
    assert.equal(ghost.res.status, 404)
    assert.equal(ghost.json.reason, 'not_found')
  })

  it('imports own chess.com games through the same pipeline', async () => {
    globalThis.fetch = (async (input: string) => {
      const url = String(input)
      if (url.endsWith('/games/archives')) return Response.json({ archives: ['https://api.chess.com/pub/player/hero/games/2026/11'] })
      if (url.endsWith('/2026/11/pgn')) return new Response(LICHESS_PGN)
      return new Response('', { status: 404 })
    }) as typeof fetch
    const s = await request('', '/api/session', 'POST', {})
    const r = await request(s.cookie, '/api/chesscom/import', 'POST', { username: 'hero', max: 10 })
    assert.equal(r.res.status, 200, JSON.stringify(r.json))
    assert.equal(r.json.source, 'chesscom')
    assert.equal(r.json.imported_count, 3) // the Chess960 game is filtered before import
    const bad = await request(s.cookie, '/api/chesscom/import', 'POST', { username: '!!' })
    assert.match(bad.json.error, /Chess\.com/)
  })

  it('scouts an opponent: opening summary, tree per position, cached fetch', async () => {
    const s = await request('', '/api/session', 'POST', {})
    const root = await request(s.cookie, '/api/scout/hero?color=w')
    assert.equal(root.res.status, 200, JSON.stringify(root.json))
    assert.equal(root.json.total_games, 2)
    assert.equal(root.json.score, 0.5)
    assert.equal(root.json.tree.moves[0].san, 'e4')
    assert.equal(root.json.tree.moves[0].games, 2)

    const fen = new Chess()
    for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']) fen.move(m)
    const deep = await request(s.cookie, `/api/scout/hero?color=w&fen=${encodeURIComponent(fen.fen())}`)
    assert.deepEqual(deep.json.tree.moves.map((m: { san: string }) => m.san).sort(), ['Nf6', 'a6'])
    assert.equal(deep.json.tree.my_turn, false)
    assert.equal(lichessCalls, 1, 'second request must come from the cache')

    assert.equal((await request(s.cookie, '/api/scout/ghost?color=w')).res.status, 404)
    assert.equal((await request(s.cookie, '/api/scout/bad%20name')).res.status, 400)
  })

  it('stores repertoire moves, drills them with SM-2 and scopes them to the owner', async () => {
    const s = await request('', '/api/session', 'POST', {})
    const post = (body: unknown) => request(s.cookie, '/api/repertoire', 'POST', body)

    assert.equal((await post({ color: 'w', line: ['e4'], san: 'Nf3' })).json.reason, 'not_your_turn')
    assert.equal((await post({ color: 'w', line: [], san: 'Nf6' })).json.reason, 'illegal_move')
    assert.equal((await post({ color: 'w', line: ['e5'], san: 'e4' })).json.reason, 'invalid_line')

    const first = await post({ color: 'w', line: [], san: 'e4' })
    assert.equal(first.res.status, 201)
    assert.equal(first.json.uci, 'e2e4')
    // Same position again replaces the answer instead of adding a second row.
    const replaced = await post({ color: 'w', line: [], san: 'd4' })
    assert.equal(replaced.json.id, first.json.id)
    assert.equal(replaced.json.san, 'd4')
    const black = await post({ color: 'b', line: ['e4'], san: 'c5' })
    assert.equal(black.res.status, 201)

    const list = await request(s.cookie, '/api/repertoire')
    assert.equal(list.json.items.length, 2)
    assert.equal(list.json.due, 2)

    const due = await request(s.cookie, '/api/repertoire/due')
    assert.equal(due.json.items.length, 2)
    assert.ok(due.json.items.every((i: Record<string, unknown>) => !('san' in i) && !('uci' in i)), 'answers must not leak')

    // The opening tree's position key matches the repertoire key.
    const white = due.json.items.find((i: { color: string }) => i.color === 'w')
    const ok = await request(s.cookie, `/api/repertoire/${white.id}/review`, 'POST', { uci: 'd2d4' })
    assert.equal(ok.json.correct, true)
    assert.equal(ok.json.interval_days, 1)
    const blackItem = due.json.items.find((i: { color: string }) => i.color === 'b')
    const wrong = await request(s.cookie, `/api/repertoire/${blackItem.id}/review`, 'POST', { san: 'e5' })
    assert.equal(wrong.json.correct, false)
    assert.equal(wrong.json.expected.san, 'c5')
    assert.equal((await request(s.cookie, '/api/repertoire')).json.due, 0)

    const other = await request('', '/api/session', 'POST', {})
    assert.equal((await request(other.cookie, `/api/repertoire/${white.id}/review`, 'POST', { uci: 'd2d4' })).res.status, 404)
    assert.equal((await request(other.cookie, `/api/repertoire/${white.id}`, 'DELETE')).res.status, 404)
    assert.equal((await request(other.cookie, '/api/repertoire')).json.items.length, 0)

    assert.equal((await request(s.cookie, `/api/repertoire/${white.id}`, 'DELETE')).json.deleted, true)
    assert.equal((await request(s.cookie, '/api/repertoire')).json.items.length, 1)
  })
})
