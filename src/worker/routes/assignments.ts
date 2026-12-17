import { Hono } from 'hono'
import type { Context, Player } from '../types.ts'
import { canAccessStudent, logDenial } from '../types.ts'
import { THEME_PRIORITY } from '../../shared/tactics.ts'
import { describeProfile, userVector } from '../../shared/recommender.ts'
import { loadProfileErrors } from './foryou.ts'

export const assignmentsRouter = new Hono<Context>()

export type AssignmentStatus = 'active' | 'done' | 'overdue'

export interface AssignmentView {
  id: string
  trainer_id: string
  trainer_name: string
  student_id: string
  theme: string | null
  target_count: number
  note: string | null
  due_at: number
  created_at: number
  /** Distinct puzzles (of the theme) solved correctly since the assignment was given. */
  solved: number
  status: AssignmentStatus
}

type Row = Omit<AssignmentView, 'solved' | 'status'>

const MAX_NOTE = 200
const DAY = 86_400_000

const denied = { error: "Доступ заборонено: відсутній дійсний зв'язок тренера з учнем.", field: 'student_id', reason: 'access_denied' }

function isTrainer(p: Player) {
  return p.role === 'trainer' || p.role === 'admin'
}

/** Progress of each assignment from the student's real attempts after it was given. */
async function withProgress(db: D1Database, rows: Row[], now = Date.now()): Promise<AssignmentView[]> {
  return Promise.all(rows.map(async (a) => {
    const r = await db.prepare(`
      SELECT COUNT(DISTINCT pa.puzzle_id) AS n
      FROM puzzle_attempt pa
      JOIN puzzle p ON p.id = pa.puzzle_id
      WHERE pa.user_id = ? AND pa.kind = 'answer' AND pa.is_correct = 1 AND pa.attempt_at >= ?
        AND (? IS NULL OR p.theme = ?)
    `).bind(a.student_id, a.created_at, a.theme, a.theme).first<{ n: number }>()
    const solved = r?.n ?? 0
    const status: AssignmentStatus = solved >= a.target_count ? 'done' : now > a.due_at ? 'overdue' : 'active'
    return { ...a, solved, status }
  }))
}

const SELECT = `
  SELECT a.id, a.trainer_id, u.name AS trainer_name, a.student_id, a.theme, a.target_count, a.note, a.due_at, a.created_at
  FROM assignment a JOIN users u ON u.id = a.trainer_id`

/** Puzzles a student can solve, per theme (own analysis puzzles and own book puzzles). */
async function availableByTheme(db: D1Database, studentId: string): Promise<Record<string, number>> {
  const { results } = await db.prepare(`
    SELECT COALESCE(p.theme, 'quiet') AS theme, COUNT(*) AS n
    FROM puzzle p
    LEFT JOIN move_classification mc ON mc.id = p.classification_id
    LEFT JOIN game_move gm ON gm.id = mc.game_move_id
    LEFT JOIN game g ON g.id = gm.game_id
    WHERE (p.origin = 'analysis' AND g.owner_id = ?) OR (p.origin = 'book' AND p.owner_id = ?)
    GROUP BY COALESCE(p.theme, 'quiet')
  `).bind(studentId, studentId).all<{ theme: string; n: number }>()
  const out: Record<string, number> = {}
  for (const r of results || []) out[r.theme] = r.n
  return out
}

async function guard(c: { env: Context['Bindings']; get: (k: 'player') => Player; req: { path: string } }, studentId: string) {
  const player = c.get('player')
  if (!isTrainer(player) || !(await canAccessStudent(c.env.DB, player, studentId)) || player.id === studentId) {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_assignment_access')
    return false
  }
  return true
}

// GET /api/trainer/students/:id/profile — the student's weakness vector and puzzles available per theme.
assignmentsRouter.get('/api/trainer/students/:id/profile', async (c) => {
  const studentId = c.req.param('id')
  if (!(await guard(c, studentId))) return c.json(denied, 403)
  const errors = await loadProfileErrors(c.env.DB, studentId)
  return c.json({
    errors: errors.length,
    profile: describeProfile(userVector(errors)),
    available: await availableByTheme(c.env.DB, studentId),
  })
})

// POST /api/trainer/students/:id/assignments { theme, target_count, due_days, note }
assignmentsRouter.post('/api/trainer/students/:id/assignments', async (c) => {
  const studentId = c.req.param('id')
  if (!(await guard(c, studentId))) return c.json(denied, 403)
  let body: { theme?: string | null; target_count?: number; due_days?: number; note?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Некоректний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }
  const theme = body.theme ? String(body.theme) : null
  if (theme && !(THEME_PRIORITY as string[]).includes(theme)) {
    return c.json({ error: 'Невідома тема завдання.', field: 'theme', reason: 'invalid_theme' }, 400)
  }
  const target = Math.floor(Number(body.target_count))
  if (!Number.isFinite(target) || target < 1 || target > 50) {
    return c.json({ error: 'Кількість вправ має бути від 1 до 50.', field: 'target_count', reason: 'invalid_target' }, 400)
  }
  const days = Math.floor(Number(body.due_days ?? 7))
  if (!Number.isFinite(days) || days < 1 || days > 60) {
    return c.json({ error: 'Термін має бути від 1 до 60 днів.', field: 'due_days', reason: 'invalid_due' }, 400)
  }
  const note = (body.note ?? '').trim().slice(0, MAX_NOTE) || null
  const now = Date.now()
  const id = crypto.randomUUID()
  await c.env.DB.prepare(
    'INSERT INTO assignment (id, trainer_id, student_id, theme, target_count, note, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(id, c.get('player').id, studentId, theme, target, note, now + days * DAY, now).run()
  const row = await c.env.DB.prepare(`${SELECT} WHERE a.id = ?`).bind(id).first<Row>()
  return c.json((await withProgress(c.env.DB, [row!]))[0], 201)
})

// GET /api/trainer/students/:id/assignments — what this trainer (or an admin) assigned to the student.
assignmentsRouter.get('/api/trainer/students/:id/assignments', async (c) => {
  const studentId = c.req.param('id')
  if (!(await guard(c, studentId))) return c.json(denied, 403)
  const { results } = await c.env.DB.prepare(`${SELECT} WHERE a.student_id = ? ORDER BY a.created_at DESC LIMIT 50`)
    .bind(studentId)
    .all<Row>()
  return c.json({ items: await withProgress(c.env.DB, results || []) })
})

// DELETE /api/trainer/assignments/:id — the trainer who gave it, or an admin.
assignmentsRouter.delete('/api/trainer/assignments/:id', async (c) => {
  const player = c.get('player')
  const row = await c.env.DB.prepare('SELECT trainer_id FROM assignment WHERE id = ?').bind(c.req.param('id')).first<{ trainer_id: string }>()
  if (!row || (row.trainer_id !== player.id && player.role !== 'admin')) {
    if (row) logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_assignment_delete')
    return c.json({ error: 'Завдання не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }
  await c.env.DB.prepare('DELETE FROM assignment WHERE id = ?').bind(c.req.param('id')).run()
  return c.json({ deleted: true })
})

// GET /api/assignments — the player's own assignments, active ones first.
assignmentsRouter.get('/api/assignments', async (c) => {
  const player = c.get('player')
  const { results } = await c.env.DB.prepare(`${SELECT} WHERE a.student_id = ? ORDER BY a.due_at ASC LIMIT 50`)
    .bind(player.id)
    .all<Row>()
  const items = await withProgress(c.env.DB, results || [])
  const order: Record<AssignmentStatus, number> = { overdue: 0, active: 1, done: 2 }
  return c.json({ items: items.sort((a, b) => order[a.status] - order[b.status] || a.due_at - b.due_at) })
})
