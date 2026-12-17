import { Hono, type Context as HonoContext } from 'hono'
import type { Context } from '../types.ts'
import { canAccessStudent, logDenial } from '../types.ts'
import type { StudentProgress } from '../../shared/sct-types.ts'

export const trainerRouter = new Hono<Context>()

const MS_PER_DAY = 86_400_000

// POST /api/trainer/link & POST /api/trainer/students
const handleTrainerLink = async (c: HonoContext<Context>) => {
  const player = c.get('player')
  if (player.role !== 'trainer' && player.role !== 'admin') {
    logDenial(c.env.DB, player.id, c.req.path, 'trainer_role_required')
    return c.json({ error: 'Доступ заборонено: потрібна роль тренера.', reason: 'trainer_role_required' }, 403)
  }

  let body: { student_id?: string; expires_at?: number }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Некоректний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }

  const studentId = body.student_id?.trim()
  if (!studentId) {
    return c.json({ error: "Ідентифікатор учня обов'язковий.", field: 'student_id', reason: 'missing_student_id' }, 400)
  }

  const student = await c.env.DB.prepare('SELECT id, name FROM users WHERE id = ?')
    .bind(studentId)
    .first<{ id: string; name: string }>()

  if (!student) {
    return c.json({ error: 'Учня не знайдено.', field: 'student_id', reason: 'student_not_found' }, 404)
  }

  const now = Date.now()
  const expiresAt = body.expires_at && body.expires_at > now ? body.expires_at : now + 90 * MS_PER_DAY

  if (studentId === player.id) {
    return c.json({ error: 'Не можна додати себе як учня.', field: 'student_id', reason: 'self_link' }, 400)
  }

  // A1-01: a trainer link starts as 'pending' until the student accepts it.
  // Admin links are active at once. Re-linking an active student keeps the
  // link active and its assigned_at; any other state becomes a fresh request.
  const initialStatus = player.role === 'admin' ? 'active' : 'pending'

  // One row per (trainer, student) pair (D-04); the unique pair index makes this atomic.
  await c.env.DB.prepare(`
    INSERT INTO trainer_student (trainer_id, student_id, assigned_at, expires_at, status)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(trainer_id, student_id) DO UPDATE SET
      assigned_at = CASE
        WHEN trainer_student.status = 'active' AND trainer_student.expires_at > ? THEN trainer_student.assigned_at
        ELSE excluded.assigned_at
      END,
      status = CASE
        WHEN trainer_student.status = 'active' AND trainer_student.expires_at > ? THEN 'active'
        ELSE excluded.status
      END,
      expires_at = excluded.expires_at
  `).bind(player.id, studentId, now, expiresAt, initialStatus, now, now).run()

  const link = await c.env.DB.prepare(
    'SELECT assigned_at, expires_at, status FROM trainer_student WHERE trainer_id = ? AND student_id = ?',
  )
    .bind(player.id, studentId)
    .first<{ assigned_at: number; expires_at: number; status: string }>()

  return c.json({
    trainer_id: player.id,
    student_id: studentId,
    student_name: student.name,
    assigned_at: link?.assigned_at ?? now,
    expires_at: link?.expires_at ?? expiresAt,
    status: link?.status ?? initialStatus,
  }, 201)
}

trainerRouter.post('/api/trainer/link', handleTrainerLink)
trainerRouter.post('/api/trainer/students', handleTrainerLink)

trainerRouter.get('/api/trainer/students', async (c) => {
  const player = c.get('player')
  if (player.role !== 'trainer' && player.role !== 'admin') {
    logDenial(c.env.DB, player.id, c.req.path, 'trainer_role_required')
    return c.json({ error: 'Доступ заборонено: потрібна роль тренера.', reason: 'trainer_role_required' }, 403)
  }

  const now = Date.now()
  // Active links and requests still waiting for the student's consent.
  const { results } = await c.env.DB.prepare(`
    SELECT
      ts.student_id,
      u.name AS student_name,
      ts.assigned_at,
      ts.expires_at,
      ts.status
    FROM trainer_student ts
    JOIN users u ON u.id = ts.student_id
    WHERE ts.trainer_id = ? AND ts.expires_at > ? AND ts.status IN ('active', 'pending')
    ORDER BY ts.assigned_at DESC
  `).bind(player.id, now).all<{
    student_id: string
    student_name: string
    assigned_at: number
    expires_at: number
    status: 'active' | 'pending'
  }>()

  return c.json(results || [])
})

trainerRouter.delete('/api/trainer/students/:student_id', async (c) => {
  const player = c.get('player')
  if (player.role !== 'trainer' && player.role !== 'admin') {
    logDenial(c.env.DB, player.id, c.req.path, 'trainer_role_required')
    return c.json({ error: 'Доступ заборонено: потрібна роль тренера.', reason: 'trainer_role_required' }, 403)
  }

  const studentId = c.req.param('student_id')
  const now = Date.now()
  await c.env.DB.prepare(
    'UPDATE trainer_student SET expires_at = ? WHERE trainer_id = ? AND student_id = ? AND expires_at > ?',
  ).bind(now, player.id, studentId, now).run()

  return c.json({ success: true, message: 'Зв’язок завершено.' })
})

// Student side (A1-01): see trainer requests and active trainers, accept,
// decline or revoke. Every user acts only on links where they are the student.
trainerRouter.get('/api/student/trainers', async (c) => {
  const player = c.get('player')
  const now = Date.now()
  const { results } = await c.env.DB.prepare(`
    SELECT ts.trainer_id, u.name AS trainer_name, ts.assigned_at, ts.expires_at, ts.status
    FROM trainer_student ts
    JOIN users u ON u.id = ts.trainer_id
    WHERE ts.student_id = ? AND ts.expires_at > ? AND ts.status IN ('active', 'pending')
    ORDER BY ts.status DESC, ts.assigned_at DESC
  `).bind(player.id, now).all<{
    trainer_id: string
    trainer_name: string
    assigned_at: number
    expires_at: number
    status: 'active' | 'pending'
  }>()
  return c.json({ student_id: player.id, items: results || [] })
})

trainerRouter.post('/api/student/trainers/:trainer_id/accept', async (c) => {
  const player = c.get('player')
  const trainerId = c.req.param('trainer_id')
  const now = Date.now()
  const res = await c.env.DB.prepare(`
    UPDATE trainer_student SET status = 'active', assigned_at = ?
    WHERE trainer_id = ? AND student_id = ? AND status = 'pending' AND expires_at > ?
  `).bind(now, trainerId, player.id, now).run()
  if (!res.meta?.changes) {
    return c.json({ error: 'Запит тренера не знайдено.', field: 'trainer_id', reason: 'request_not_found' }, 404)
  }
  return c.json({ success: true, status: 'active' })
})

trainerRouter.post('/api/student/trainers/:trainer_id/decline', async (c) => {
  const player = c.get('player')
  const trainerId = c.req.param('trainer_id')
  const now = Date.now()
  // Declines a pending request or revokes an active link; access ends at once.
  const res = await c.env.DB.prepare(`
    UPDATE trainer_student SET status = 'declined', expires_at = ?
    WHERE trainer_id = ? AND student_id = ? AND status IN ('active', 'pending') AND expires_at > ?
  `).bind(now, trainerId, player.id, now).run()
  if (!res.meta?.changes) {
    return c.json({ error: 'Зв’язок з тренером не знайдено.', field: 'trainer_id', reason: 'request_not_found' }, 404)
  }
  return c.json({ success: true, status: 'declined' })
})

trainerRouter.get('/api/trainer/students/:id/progress', async (c) => {
  const player = c.get('player')
  const studentId = c.req.param('id')

  const hasAccess = await canAccessStudent(c.env.DB, player, studentId)
  if (!hasAccess) {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_student_progress_access')
    return c.json({
      error: "Доступ заборонено: відсутній дійсний зв'язок тренера з учнем.",
      field: 'student_id',
      reason: 'access_denied',
    }, 403)
  }

  const student = await c.env.DB.prepare('SELECT id, name FROM users WHERE id = ?')
    .bind(studentId)
    .first<{ id: string; name: string }>()

  if (!student) {
    return c.json({ error: 'Учня не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  // Period filter (D-04): ?from= and ?to= accept ISO dates or ms timestamps.
  // Date-only values are expanded to UTC day boundaries; a lone bound and a
  // reversed range are client errors, not silent empty results.
  const url = new URL(c.req.url)
  const rawFrom = url.searchParams.get('from')
  const rawTo = url.searchParams.get('to')
  const parsePeriod = (value: string, endOfDay: boolean): number | null => {
    const text = value.trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      const t = Date.parse(`${text}T00:00:00Z`)
      if (Number.isNaN(t)) return null
      return endOfDay ? t + MS_PER_DAY - 1 : t
    }
    const numeric = Number(text)
    if (text !== '' && !Number.isNaN(numeric)) return numeric
    const parsed = Date.parse(text)
    return Number.isNaN(parsed) ? null : parsed
  }

  const now = Date.now()
  let periodFrom = 0
  let periodTo = now

  if (Boolean(rawFrom) !== Boolean(rawTo)) {
    return c.json(
      {
        error: 'Вкажіть обидві межі періоду: from і to.',
        field: rawFrom ? 'to' : 'from',
        reason: 'missing_period_bound',
      },
      400,
    )
  }

  if (rawFrom && rawTo) {
    const from = parsePeriod(rawFrom, false)
    const to = parsePeriod(rawTo, true)
    if (from === null || to === null) {
      return c.json(
        { error: 'Некоректна дата періоду.', field: 'period', reason: 'invalid_period_date' },
        400,
      )
    }
    if (from > to) {
      return c.json(
        { error: 'Початок періоду не може бути пізніше кінця.', field: 'period', reason: 'invalid_period_range' },
        400,
      )
    }
    periodFrom = from
    periodTo = to
  }

  const gamesCountRes = await c.env.DB.prepare(
    'SELECT COUNT(id) AS count FROM game WHERE owner_id = ? AND created_at BETWEEN ? AND ?',
  ).bind(studentId, periodFrom, periodTo).first<{ count: number }>()
  const gamesCount = gamesCountRes?.count ?? 0

  const movesRes = await c.env.DB.prepare(`
    SELECT
      COUNT(mc.id) AS total_classified,
      COUNT(CASE WHEN mc.category IN ('good', 'excellent', 'book') THEN 1 END) AS accurate_moves
    FROM game g
    JOIN game_move gm ON gm.game_id = g.id
    JOIN move_classification mc ON mc.game_move_id = gm.id
    WHERE g.owner_id = ? AND g.created_at BETWEEN ? AND ?
      AND ((g.owner_color = 'w' AND gm.half_move % 2 = 1) OR (g.owner_color = 'b' AND gm.half_move % 2 = 0))
  `).bind(studentId, periodFrom, periodTo).first<{ total_classified: number; accurate_moves: number }>()

  const totalClassified = movesRes?.total_classified ?? 0
  const accurateMoves = movesRes?.accurate_moves ?? 0
  const accuracyPct = totalClassified > 0 ? Math.round((accurateMoves / totalClassified) * 100) : 0

  // Answer-only attempts (D-04): exclude rating rows so avg_attempts is honest.
  const puzzleRes = await c.env.DB.prepare(`
    SELECT
      COUNT(DISTINCT p.id) AS puzzles_total,
      COUNT(DISTINCT CASE WHEN pa.is_correct = 1 THEN p.id END) AS puzzles_solved,
      COUNT(pa.id) AS total_attempts
    FROM game g
    JOIN game_move gm ON gm.game_id = g.id
    JOIN move_classification mc ON mc.game_move_id = gm.id
    JOIN puzzle p ON p.classification_id = mc.id
    LEFT JOIN puzzle_attempt pa
      ON pa.puzzle_id = p.id AND pa.user_id = ?
      AND pa.attempt_at BETWEEN ? AND ?
      AND pa.kind = 'answer'
    WHERE g.owner_id = ? AND g.created_at BETWEEN ? AND ?
  `).bind(studentId, periodFrom, periodTo, studentId, periodFrom, periodTo).first<{
    puzzles_total: number
    puzzles_solved: number
    total_attempts: number
  }>()

  const puzzlesTotal = puzzleRes?.puzzles_total ?? 0
  const puzzlesSolved = puzzleRes?.puzzles_solved ?? 0
  const totalAttempts = puzzleRes?.total_attempts ?? 0
  const avgAttempts = puzzlesTotal > 0 ? Number((totalAttempts / puzzlesTotal).toFixed(1)) : 0

  // Honest trend (D-04): compare accuracy in the current window vs the previous
  // equal-length window. Returns a signed delta in percentage points.
  const windowMs = periodTo - periodFrom
  const prevFrom = periodFrom - windowMs
  const prevMovesRes = await c.env.DB.prepare(`
    SELECT
      COUNT(mc.id) AS total_classified,
      COUNT(CASE WHEN mc.category IN ('good', 'excellent', 'book') THEN 1 END) AS accurate_moves
    FROM game g
    JOIN game_move gm ON gm.game_id = g.id
    JOIN move_classification mc ON mc.game_move_id = gm.id
    WHERE g.owner_id = ? AND g.created_at BETWEEN ? AND ?
      AND ((g.owner_color = 'w' AND gm.half_move % 2 = 1) OR (g.owner_color = 'b' AND gm.half_move % 2 = 0))
  `).bind(studentId, prevFrom, periodFrom).first<{ total_classified: number; accurate_moves: number }>()

  const prevTotal = prevMovesRes?.total_classified ?? 0
  const prevAccurate = prevMovesRes?.accurate_moves ?? 0
  const prevAccuracy = prevTotal > 0 ? (prevAccurate / prevTotal) * 100 : 0
  const improvementTrend = prevTotal > 0 ? Math.round(accuracyPct - prevAccuracy) : 0

  const progress: StudentProgress = {
    student_id: studentId,
    student_name: student.name,
    games_count: gamesCount,
    accuracy_pct: accuracyPct,
    puzzles_total: puzzlesTotal,
    puzzles_solved: puzzlesSolved,
    avg_attempts: avgAttempts,
    improvement_trend: improvementTrend,
  }

  return c.json(progress)
})
