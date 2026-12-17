import { Hono } from 'hono'
import { Chess } from 'chess.js'
import type { Context } from '../types.ts'
import { logDenial, normalizeFen } from '../types.ts'
import { zobrist64 } from '../../shared/zobrist.ts'
import { calculateSM2 } from '../../shared/repetition.ts'
import type { OwnerColor } from '../../shared/sct-types.ts'

export const repertoireRouter = new Hono<Context>()

export interface RepertoireMove {
  id: string
  color: OwnerColor
  zobrist64: string
  fen_norm: string
  /** SAN moves from the start position to the drilled position, space-separated. */
  line: string
  uci: string
  san: string
  repetitions: number
  ease_factor: number
  interval_days: number
  next_review_at: number
  last_correct: number | null
  created_at: number
}

const MAX_LINE = 60

const invalid = (error: string, field: string, reason: string) => ({ error, field, reason })

// POST /api/repertoire { color, line: SAN[], san } — "in this position I play <san>".
// One answer per position and colour: adding again replaces it and restarts the schedule.
repertoireRouter.post('/api/repertoire', async (c) => {
  const player = c.get('player')
  let body: { color?: string; line?: unknown; san?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json(invalid('Некоректний JSON у запиті.', 'body', 'invalid_json'), 400)
  }
  const color: OwnerColor = body.color === 'b' ? 'b' : 'w'
  const line = Array.isArray(body.line) ? body.line : []
  if (line.length > MAX_LINE || !line.every((m) => typeof m === 'string')) {
    return c.json(invalid('Некоректна лінія ходів.', 'line', 'invalid_line'), 400)
  }
  const chess = new Chess()
  try {
    for (const san of line as string[]) chess.move(san)
  } catch {
    return c.json(invalid('Некоректна лінія ходів.', 'line', 'invalid_line'), 400)
  }
  if (chess.turn() !== color) {
    return c.json(invalid('У цій позиції ходить суперник.', 'color', 'not_your_turn'), 400)
  }
  const fenNorm = normalizeFen(chess.fen())
  let move
  try {
    move = chess.move(String(body.san ?? ''))
  } catch {
    return c.json(invalid('Неможливий хід у цій позиції.', 'san', 'illegal_move'), 400)
  }

  const now = Date.now()
  const key = zobrist64(fenNorm)
  const row = await c.env.DB.prepare(`
    INSERT INTO repertoire_move (id, owner_id, color, zobrist64, fen_norm, line, uci, san, next_review_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(owner_id, color, zobrist64) DO UPDATE SET
      uci = excluded.uci, san = excluded.san, line = excluded.line,
      repetitions = 0, ease_factor = 2.5, interval_days = 0,
      next_review_at = excluded.next_review_at, last_correct = NULL
    RETURNING *
  `).bind(
    crypto.randomUUID(), player.id, color, key, fenNorm, (line as string[]).join(' '),
    `${move.from}${move.to}${move.promotion ?? ''}`, move.san, now, now,
  ).first<RepertoireMove & { owner_id: string }>()

  const { owner_id: _owner, ...item } = row!
  return c.json(item, 201)
})

// GET /api/repertoire?color= — the player's whole repertoire plus the due count.
repertoireRouter.get('/api/repertoire', async (c) => {
  const player = c.get('player')
  const color = c.req.query('color')
  const filter = color === 'w' || color === 'b' ? ' AND color = ?' : ''
  const binds: unknown[] = [player.id]
  if (filter) binds.push(color)
  const { results } = await c.env.DB.prepare(
    `SELECT id, color, zobrist64, fen_norm, line, uci, san, repetitions, ease_factor, interval_days,
            next_review_at, last_correct, created_at
     FROM repertoire_move WHERE owner_id = ?${filter} ORDER BY color, length(line), line`,
  ).bind(...binds).all<RepertoireMove>()
  const items = results || []
  const now = Date.now()
  return c.json({ items, due: items.filter((i) => i.next_review_at <= now).length })
})

// GET /api/repertoire/due?limit= — positions to drill now, most overdue first.
repertoireRouter.get('/api/repertoire/due', async (c) => {
  const player = c.get('player')
  const limit = Math.max(1, Math.min(50, Number(c.req.query('limit')) || 20))
  const { results } = await c.env.DB.prepare(
    `SELECT id, color, fen_norm, line FROM repertoire_move
     WHERE owner_id = ? AND next_review_at <= ? ORDER BY next_review_at LIMIT ?`,
  ).bind(player.id, Date.now(), limit).all<Pick<RepertoireMove, 'id' | 'color' | 'fen_norm' | 'line'>>()
  // The answer is not sent: the client only learns it after reviewing.
  return c.json({ items: results || [] })
})

async function ownedMove(c: { env: Context['Bindings']; get: (k: 'player') => Context['Variables']['player'] }, id: string) {
  const player = c.get('player')
  const row = await c.env.DB.prepare('SELECT * FROM repertoire_move WHERE id = ?')
    .bind(id)
    .first<RepertoireMove & { owner_id: string }>()
  if (row && row.owner_id !== player.id) logDenial(c.env.DB, player.id, `/api/repertoire/${id}`, 'unauthorized_repertoire_access')
  return row && row.owner_id === player.id ? row : null
}

const notFound = { error: 'Хід репертуару не знайдено.', field: 'id', reason: 'not_found' }

// POST /api/repertoire/:id/review { san } — check the answer and reschedule with SM-2.
repertoireRouter.post('/api/repertoire/:id/review', async (c) => {
  const row = await ownedMove(c, c.req.param('id'))
  if (!row) return c.json(notFound, 404)
  let body: { san?: string; uci?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json(invalid('Некоректний JSON у запиті.', 'body', 'invalid_json'), 400)
  }
  let played: string | null = null
  try {
    const chess = new Chess(`${row.fen_norm} 0 1`)
    const uci = body.uci ?? ''
    const m = uci.length >= 4
      ? chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      : chess.move(String(body.san ?? ''))
    played = `${m.from}${m.to}${m.promotion ?? ''}`
  } catch {
    played = null
  }
  const correct = played === row.uci
  const next = calculateSM2(correct ? 'good' : 'again', {
    repetitions: row.repetitions,
    easeFactor: row.ease_factor,
    intervalDays: row.interval_days,
  })
  await c.env.DB.prepare(
    `UPDATE repertoire_move SET repetitions = ?, ease_factor = ?, interval_days = ?, next_review_at = ?, last_correct = ?
     WHERE id = ?`,
  ).bind(next.repetitions, next.easeFactor, next.intervalDays, next.nextReviewAt, correct ? 1 : 0, row.id).run()
  return c.json({ correct, expected: { san: row.san, uci: row.uci }, next_review_at: next.nextReviewAt, interval_days: next.intervalDays })
})

// DELETE /api/repertoire/:id
repertoireRouter.delete('/api/repertoire/:id', async (c) => {
  const row = await ownedMove(c, c.req.param('id'))
  if (!row) return c.json(notFound, 404)
  await c.env.DB.prepare('DELETE FROM repertoire_move WHERE id = ?').bind(row.id).run()
  return c.json({ deleted: true })
})
