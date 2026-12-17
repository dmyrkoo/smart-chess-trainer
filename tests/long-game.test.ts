import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'

/** A deterministic legal game of `plies` half-moves that never ends early (seeded random playout). */
function longGame(plies: number): string {
  for (let seed = 1; seed < 50; seed++) {
    let state = seed
    const rand = () => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 2 ** 32)
    const chess = new Chess()
    while (chess.history().length < plies) {
      const safe = chess.moves().filter((m) => {
        chess.move(m)
        const ok = !chess.isGameOver()
        chess.undo()
        return ok
      })
      if (!safe.length) break
      chess.move(safe[Math.floor(rand() * safe.length)])
    }
    if (chess.history().length === plies) return chess.pgn()
  }
  throw new Error('could not build a long game')
}

test('analyses games longer than 100 plies (D1 allows only 100 bound parameters)', async () => {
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
    return { status: res.status, body: await res.json() as Record<string, unknown> }
  }
  try {
    await request('/api/session', {})
    const pgn = longGame(140)
    const imported = await request('/api/games/import', { pgn, color: 'w' })
    assert.equal(imported.status, 201, JSON.stringify(imported.body))
    assert.ok((imported.body.move_count as number) >= 120, `only ${imported.body.move_count} plies`)
    await Promise.all(pending)
    const status = await request(`/api/games/${imported.body.id}/status`)
    assert.equal(status.body.status, 'complete', JSON.stringify(status.body))
  } finally {
    db.close()
  }
})
