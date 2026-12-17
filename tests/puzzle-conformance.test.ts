import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const origin = 'http://127.0.0.1:5184'
const book = ['[Event "Opening drill"]', '[SetUp "1"]', `[FEN "${DEFAULT_POSITION}"]`, '', '1. e4 e5 2. Nf3 *'].join('\n')
// Black misses 2...Bxg4 — a puzzle with a unique answer (see checkUniqueSolution).
const game = '1. e4 d5 2. Qg4 Nf6'

interface PublicPuzzle {
  id: string
  fen: string
  origin: 'analysis' | 'book'
}

function assertPrivateAnswer(view: PublicPuzzle) {
  assert.equal(Object.hasOwn(view, 'solution_line'), false)
  assert.equal(Object.hasOwn(view, 'correct_move'), false)
}

for (const source of ['book', 'analysis'] as const) {
  test(`${source} grades the first move, records both attempts and updates the schedule`, async (t) => {
    resetRateLimits()
    const db = new SqliteD1()
    t.after(() => db.close())
    const pending: Promise<unknown>[] = []
    let cookie = ''
    async function request(path: string, body?: unknown, status = 200) {
      const response = await app.request(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      }, { APP_ORIGIN: origin, DB: db, EVAL_MODE: 'static' }, {
        waitUntil: (promise: Promise<unknown>) => pending.push(promise),
        passThroughOnException() { }, props: {},
      })
      assert.equal(response.status, status, path)
      const nextCookie = response.headers.get('set-cookie')
      if (nextCookie) cookie = nextCookie.split(';')[0]
      return response.json()
    }

    const session = await request('/api/session', {})
    let gameId: string | undefined
    if (source === 'book') {
      assert.equal((await request('/api/puzzles/import-book', { pgn: book })).imported_count, 1)
    } else {
      gameId = (await request('/api/games/import', { pgn: game, color: 'b' }, 201)).id
      await Promise.all(pending)
      assert.equal((await request(`/api/games/${gameId}/status`)).status, 'complete')
    }
    const dueEnvelope = await request('/api/puzzles/due') as { items: PublicPuzzle[] }
    const due = dueEnvelope.items
    const puzzle = due.find(view => view.origin === source)
    assert.ok(puzzle)
    due.forEach(assertPrivateAnswer)
    if (gameId) {
      const list: PublicPuzzle[] = await request(`/api/games/${gameId}/puzzles`)
      assert.ok(list.some(view => view.id === puzzle.id))
      list.forEach(assertPrivateAnswer)
    }

    let expected = 'e2e4'
    let other = 'g1f3' // Third move of the book line, also legal in its starting position.
    if (source === 'analysis') {
      const position = db.queryFirst<{ best_move: string }>(
        `SELECT pe.best_move FROM puzzle p
         JOIN move_classification mc ON mc.id = p.classification_id
         JOIN game_move m ON m.id = mc.game_move_id
         JOIN position_eval pe ON pe.position_id = m.position_before_id WHERE p.id = ?`, puzzle.id,
      )
      assert.ok(position?.best_move)
      expected = position.best_move
      const legal = new Chess(puzzle.fen).moves({ verbose: true }).map(move => move.lan)
      assert.ok(legal.includes(expected))
      const alternative = legal.find(move => move !== expected)
      assert.ok(alternative)
      other = alternative
    } else {
      assert.equal(db.queryFirst<{ solution_line: string }>('SELECT solution_line FROM puzzle WHERE id = ?', puzzle.id)?.solution_line,
        'e2e4 e7e5 g1f3')
    }

    const attemptPath = `/api/puzzles/${puzzle.id}/attempt`
    const first = await request(attemptPath, { answer: other, algorithm: 'leitner' })
    assert.equal(first.correct, false)
    const second = await request(attemptPath, { answer: expected, algorithm: 'leitner' })
    assert.equal(second.correct, true)
    assert.equal(second.correct_move, expected)
    assert.ok(second.next_review_at > Date.now())

    const attempts = db.queryAll<{ answer: string; is_correct: number; next_review_at: number }>(
      "SELECT answer, is_correct, next_review_at FROM puzzle_attempt WHERE puzzle_id = ? AND user_id = ? AND kind = 'answer' ORDER BY rowid",
      puzzle.id, session.id,
    )
    assert.deepEqual(attempts.map(row => [row.answer, row.is_correct]), [[other, 0], [expected, 1]])
    assert.equal(attempts[1].next_review_at, second.next_review_at)
    const schedule = await request('/api/puzzles/schedule')
    const scheduled = Object.values(schedule.buckets as Record<string, Array<{ id: string; next_review_at: number }>>)
      .flat().filter(row => row.id === puzzle.id)
    assert.equal(scheduled.length, 1)
    assert.equal(scheduled[0].next_review_at, second.next_review_at)
    const remainingEnvelope = await request('/api/puzzles/due') as { items: PublicPuzzle[] }
    const remaining = remainingEnvelope.items
    assert.equal(remaining.some(view => view.id === puzzle.id), false)
  })
}

