import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, initialize, resetRateLimits } from '../src/worker/index.ts'
import {
  claim,
  complete,
  drainGame,
  enqueue,
  fail,
  getJob,
  LEASE_MS,
  MAX_ATTEMPTS,
} from '../src/worker/queue/analysis-queue.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'
const SCHOLARS_MATE = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#'

type D1 = D1Database
const asD1 = (db: SqliteD1) => db as unknown as D1

async function seedGame(db: SqliteD1, gameId = crypto.randomUUID(), status = 'importing') {
  const userId = 'u-' + gameId
  db.queryRun(
    "INSERT INTO users (id, name, role, token_hash, expires_at) VALUES (?, 'Тест', 'player', ?, ?)",
    userId, 'tok-' + gameId, Date.now() + 86_400_000,
  )
  db.queryRun(
    "INSERT INTO game (id, owner_id, pgn, owner_color, status, move_count, pgn_hash) VALUES (?, ?, '1. e4 *', 'w', ?, 1, ?)",
    gameId, userId, status, 'h-' + gameId,
  )
  return gameId
}

const ctx = {
  waitUntil: (p: Promise<unknown>) => void p.catch(() => {}),
  passThroughOnException: () => {},
  props: {},
}

async function request(env: Record<string, unknown>, cookie: string, path: string, method = 'GET', body?: unknown) {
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
  return { status: res.status, body: text ? JSON.parse(text) : null, cookie: setCookie ? setCookie.split(';')[0] : cookie }
}

async function until<T>(fn: () => Promise<T>, ok: (v: T) => boolean, timeoutMs = 10_000): Promise<T> {
  const started = Date.now()
  for (;;) {
    const v = await fn()
    if (ok(v)) return v
    if (Date.now() - started > timeoutMs) throw new Error('timeout waiting for condition')
    await new Promise((r) => setTimeout(r, 20))
  }
}

describe('Durable analysis queue (D1 analysis_job)', () => {
  let db: SqliteD1
  beforeEach(async () => {
    db = new SqliteD1()
    await initialize(asD1(db))
  })
  afterEach(() => db.close())

  it('enqueue is idempotent: two enqueues leave one job row', async () => {
    const id = await seedGame(db)
    await enqueue(asD1(db), id)
    await enqueue(asD1(db), id)
    const rows = db.queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM analysis_job WHERE game_id = ?', id)
    assert.equal(rows[0].n, 1)
    assert.equal((await getJob(asD1(db), id))?.status, 'queued')
  })

  it('two concurrent claims produce exactly one winner', async () => {
    const id = await seedGame(db)
    await enqueue(asD1(db), id)
    const [a, b] = await Promise.all([claim(asD1(db), id), claim(asD1(db), id)])
    assert.equal([a, b].filter(Boolean).length, 1)
    const job = await getJob(asD1(db), id)
    assert.equal(job?.status, 'analyzing')
    assert.equal(job?.attempts, 1)
    assert.equal(db.queryFirst<{ status: string }>('SELECT status FROM game WHERE id = ?', id)?.status, 'analyzing')
  })

  it('a failed attempt goes back to the queue with attempts=1', async () => {
    const id = await seedGame(db)
    await enqueue(asD1(db), id)
    await claim(asD1(db), id)
    assert.equal(await fail(asD1(db), id, 'boom'), 'queued')
    const job = await getJob(asD1(db), id)
    assert.equal(job?.status, 'queued')
    assert.equal(job?.attempts, 1)
    assert.equal(job?.last_error, 'boom')
    assert.equal(db.queryFirst<{ status: string }>('SELECT status FROM game WHERE id = ?', id)?.status, 'importing')
  })

  it(`after ${MAX_ATTEMPTS} failures the job and the game are failed and no longer claimable`, async () => {
    const id = await seedGame(db)
    await enqueue(asD1(db), id)
    let last = ''
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      assert.ok(await claim(asD1(db), id), `claim ${i + 1}`)
      last = await fail(asD1(db), id, `err ${i + 1}`)
    }
    assert.equal(last, 'failed')
    assert.equal(await claim(asD1(db), id), null)
    assert.equal(db.queryFirst<{ status: string }>('SELECT status FROM game WHERE id = ?', id)?.status, 'failed')
  })

  it('an expired lease is reclaimable, an active lease is not', async () => {
    const id = await seedGame(db)
    const t0 = 1_000_000
    await enqueue(asD1(db), id, t0)
    assert.ok(await claim(asD1(db), id, t0))
    assert.equal(await claim(asD1(db), id, t0 + LEASE_MS - 1), null)
    const reclaimed = await claim(asD1(db), id, t0 + LEASE_MS + 1)
    assert.ok(reclaimed)
    assert.equal(reclaimed?.attempts, 2)
  })

  it('a completed job is never reclaimed', async () => {
    const id = await seedGame(db)
    await enqueue(asD1(db), id)
    await claim(asD1(db), id)
    await complete(asD1(db), id)
    assert.equal(await claim(asD1(db), id, Date.now() + 10 * LEASE_MS), null)
    assert.equal(db.queryFirst<{ status: string }>('SELECT status FROM game WHERE id = ?', id)?.status, 'complete')
  })

  it('drainGame retries inline and completes after transient failures', async () => {
    const id = await seedGame(db)
    await enqueue(asD1(db), id)
    let calls = 0
    const status = await drainGame(asD1(db), id, async () => {
      calls++
      if (calls < 3) throw new Error(`transient ${calls}`)
    })
    assert.equal(status, 'complete')
    assert.equal(calls, 3)
    assert.equal((await getJob(asD1(db), id))?.attempts, 3)
  })
})

describe('Durable analysis queue — API and migration', () => {
  let db: SqliteD1
  let env: Record<string, unknown>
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

  it('re-running analysis is idempotent (same classification and puzzle counts)', async () => {
    const s = await request(env, '', '/api/session', 'POST', {})
    const imported = await request(env, s.cookie, '/api/games/import', 'POST', { pgn: SCHOLARS_MATE, color: 'b' })
    assert.equal(imported.status, 201)
    assert.equal(imported.body.status, 'queued')
    const id = imported.body.id as string
    await until(() => request(env, s.cookie, `/api/games/${id}/status`), (r) => r.body.status === 'complete')
    const count = () => ({
      cls: db.queryFirst<{ n: number }>(
        'SELECT COUNT(*) AS n FROM move_classification mc JOIN game_move gm ON gm.id = mc.game_move_id WHERE gm.game_id = ?', id)?.n,
      pz: db.queryFirst<{ n: number }>(
        `SELECT COUNT(*) AS n FROM puzzle p JOIN move_classification mc ON mc.id = p.classification_id
         JOIN game_move gm ON gm.id = mc.game_move_id WHERE gm.game_id = ?`, id)?.n,
    })
    const first = count()
    const again = await request(env, s.cookie, `/api/games/${id}/analyze`, 'POST', {})
    assert.equal(again.status, 200)
    assert.equal(again.body.status, 'complete')
    assert.deepEqual(count(), first)
    assert.ok((first.cls ?? 0) > 0)
  })

  it('the status endpoint reports queued and rescues an orphaned job', async () => {
    const s = await request(env, '', '/api/session', 'POST', {})
    const imported = await request(env, s.cookie, '/api/games/import', 'POST', { pgn: SCHOLARS_MATE, color: 'w' })
    const id = imported.body.id as string
    await until(() => request(env, s.cookie, `/api/games/${id}/status`), (r) => r.body.status === 'complete')
    // Simulate a lost waitUntil: job back to queued, untouched for a minute.
    db.queryRun("UPDATE analysis_job SET status = 'queued', attempts = 0, updated_at = ? WHERE game_id = ?", Date.now() - 60_000, id)
    db.queryRun("UPDATE game SET status = 'importing' WHERE id = ?", id)
    const first = await request(env, s.cookie, `/api/games/${id}/status`)
    assert.ok(['queued', 'analyzing', 'complete'].includes(first.body.status))
    const done = await until(() => request(env, s.cookie, `/api/games/${id}/status`), (r) => r.body.status === 'complete')
    assert.equal(done.body.status, 'complete')
    const list = await request(env, s.cookie, '/api/games')
    assert.ok(['queued', 'analyzing', 'complete', 'failed'].includes(list.body.items[0].status))
  })

  it('migration runs twice on existing data, backfills stuck games and keeps FK cascade', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sct-queue-'))
    const file = join(dir, 'db.sqlite')
    try {
      const a = new SqliteD1(file)
      // Pre-queue database: create the old schema, then a game stuck mid-analysis.
      await initialize(asD1(a))
      a.queryRun('DROP TABLE analysis_job')
      const stuck = await seedGame(a, 'stuck-game', 'analyzing')
      await seedGame(a, 'done-game', 'complete')
      a.close()

      for (let run = 0; run < 2; run++) {
        const b = new SqliteD1(file)
        await initialize(asD1(b))
        assert.equal(b.queryFirst<{ n: number }>('SELECT COUNT(*) AS n FROM game')?.n, 2)
        assert.equal(b.queryAll('PRAGMA foreign_key_check').length, 0)
        const jobs = b.queryAll<{ game_id: string; status: string }>('SELECT game_id, status FROM analysis_job')
        assert.deepEqual(jobs.map((j) => ({ ...j })), [{ game_id: stuck, status: 'queued' }])
        b.close()
      }

      const c = new SqliteD1(file)
      c.queryRun('DELETE FROM game WHERE id = ?', stuck)
      assert.equal(c.queryFirst<{ n: number }>('SELECT COUNT(*) AS n FROM analysis_job')?.n, 0)
      c.close()
    } finally {
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch {
        // Windows may keep the SQLite file locked briefly; the temp dir is disposable.
      }
    }
  })
})
