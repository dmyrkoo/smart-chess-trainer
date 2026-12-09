import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'

function makeClient(db: SqliteD1, pending: Promise<unknown>[]) {
  let cookie = ''
  return async (path: string, method = 'GET', body?: unknown) => {
    const res = await app.request(path, {
      method,
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    }, { APP_ORIGIN: ORIGIN, DB: db, EVAL_MODE: 'static' }, {
      waitUntil: (p: Promise<unknown>) => pending.push(p),
      passThroughOnException() {},
      props: {},
    })
    const c = res.headers.get('set-cookie')
    if (c) cookie = c.split(';')[0]
    return { status: res.status, body: await res.json() as Record<string, any> }
  }
}

describe('Trainer assignments', () => {
  it('assigns theme tasks, tracks real progress and enforces the trainer-student link', async () => {
    resetRateLimits()
    const db = new SqliteD1()
    const pending: Promise<unknown>[] = []
    try {
      const student = makeClient(db, pending)
      const studentId = (await student('/api/demo/session', 'POST', { role: 'player' })).body.id as string
      await student('/api/games/import', 'POST', { pgn: '1. e4 d5 2. Qg4 Nf6', color: 'b' })
      await Promise.all(pending)

      const trainer = makeClient(db, pending)
      await trainer('/api/demo/session', 'POST', { role: 'trainer' })
      const outsider = makeClient(db, pending)
      await outsider('/api/demo/session', 'POST', { role: 'trainer' })

      // No link yet: denied and logged.
      assert.equal((await trainer(`/api/trainer/students/${studentId}/profile`)).status, 403)
      const link = await trainer('/api/trainer/students', 'POST', { student_id: studentId })
      assert.equal(link.status, 201)
      // A1-01: pending until the student accepts.
      assert.equal((await trainer(`/api/trainer/students/${studentId}/profile`)).status, 403)
      assert.equal((await student(`/api/student/trainers/${link.body.trainer_id}/accept`, 'POST', {})).status, 200)

      const profile = await trainer(`/api/trainer/students/${studentId}/profile`)
      assert.equal(profile.status, 200)
      assert.equal(profile.body.profile[0].dim, 'hanging')
      assert.equal(profile.body.available.hanging, 1)

      // Validation.
      assert.equal((await trainer(`/api/trainer/students/${studentId}/assignments`, 'POST', { theme: 'nonsense', target_count: 3 })).body.reason, 'invalid_theme')
      assert.equal((await trainer(`/api/trainer/students/${studentId}/assignments`, 'POST', { theme: 'fork', target_count: 0 })).body.reason, 'invalid_target')
      assert.equal((await trainer(`/api/trainer/students/${studentId}/assignments`, 'POST', { theme: 'fork', target_count: 3, due_days: 99 })).body.reason, 'invalid_due')

      const created = await trainer(`/api/trainer/students/${studentId}/assignments`, 'POST', { theme: 'hanging', target_count: 1, due_days: 3, note: 'Шукайте незахищені фігури' })
      assert.equal(created.status, 201)
      assert.deepEqual([created.body.solved, created.body.status, created.body.theme], [0, 'active', 'hanging'])
      const anyTheme = await trainer(`/api/trainer/students/${studentId}/assignments`, 'POST', { theme: null, target_count: 2, due_days: 7 })
      assert.equal(anyTheme.status, 201)

      // Another trainer without a link sees nothing and cannot assign or delete.
      assert.equal((await outsider(`/api/trainer/students/${studentId}/assignments`)).status, 403)
      assert.equal((await outsider(`/api/trainer/students/${studentId}/assignments`, 'POST', { theme: 'fork', target_count: 1 })).status, 403)
      assert.equal((await outsider(`/api/trainer/assignments/${created.body.id}`, 'DELETE')).status, 404)
      const denials = db.db.prepare("SELECT count(*) AS n FROM access_denial_log WHERE reason LIKE 'unauthorized_assignment%'").get() as { n: number }
      assert.ok(denials.n >= 3)

      // A player cannot use trainer endpoints even for themselves.
      assert.equal((await student(`/api/trainer/students/${studentId}/profile`)).status, 403)

      // The student solves the hanging-piece puzzle (2...Bxg4) → the first task is done.
      const due = await student('/api/puzzles/due?theme=hanging')
      const puzzleId = due.body.items[0].id as string
      const attempt = await student(`/api/puzzles/${puzzleId}/attempt`, 'POST', { answer: 'c8g4', algorithm: 'leitner' })
      assert.equal(attempt.body.correct, true, JSON.stringify(attempt.body))

      const mine = await student('/api/assignments')
      assert.equal(mine.body.items.length, 2)
      const done = mine.body.items.find((a: any) => a.theme === 'hanging')
      assert.deepEqual([done.solved, done.status, done.trainer_name.length > 0, done.note], [1, 'done', true, 'Шукайте незахищені фігури'])
      const open = mine.body.items.find((a: any) => a.theme === null)
      assert.deepEqual([open.solved, open.status], [1, 'active'])
      assert.equal(mine.body.items[0].status, 'active', 'unfinished tasks come first')

      // Overdue once the deadline passes without enough solved puzzles.
      db.db.prepare('UPDATE assignment SET due_at = ? WHERE theme IS NULL').run(Date.now() - 1000)
      assert.equal((await student('/api/assignments')).body.items.find((a: any) => a.theme === null).status, 'overdue')

      assert.equal((await trainer(`/api/trainer/assignments/${created.body.id}`, 'DELETE')).body.deleted, true)
      assert.equal((await student('/api/assignments')).body.items.length, 1)
    } finally {
      db.close()
    }
  })
})
