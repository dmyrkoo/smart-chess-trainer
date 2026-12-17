import { Hono } from 'hono'
import type { Context } from '../types.ts'
import { logDenial } from '../types.ts'

export const adminRouter = new Hono<Context>()

// GET /api/admin/audit-log — last N access denials (admin only)
adminRouter.get('/api/admin/audit-log', async (c) => {
  const player = c.get('player')
  if (player.role !== 'admin') {
    logDenial(c.env.DB, player.id, c.req.path, 'admin_role_required')
    return c.json({ error: 'Доступ заборонено: потрібна роль адміністратора.', reason: 'admin_role_required' }, 403)
  }

  const url = new URL(c.req.url)
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 100, 1), 500)
  const format = url.searchParams.get('format')

  const { results } = await c.env.DB.prepare(`
    SELECT
      adl.id,
      adl.user_id,
      COALESCE(u.name, 'невідомий') AS user_name,
      adl.resource,
      adl.reason,
      adl.attempted_at
    FROM access_denial_log adl
    LEFT JOIN users u ON u.id = adl.user_id
    ORDER BY adl.attempted_at DESC
    LIMIT ?
  `)
    .bind(limit)
    .all<{
      id: string
      user_id: string | null
      user_name: string
      resource: string
      reason: string
      attempted_at: number
    }>()

  const rows = results || []

  if (format === 'csv') {
    const header = 'id,user_id,user_name,resource,reason,attempted_at\n'
    const csvRows = rows.map((r) =>
      [
        r.id,
        r.user_id ?? '',
        `"${(r.user_name || '').replace(/"/g, '""')}"`,
        `"${r.resource.replace(/"/g, '""')}"`,
        r.reason,
        new Date(r.attempted_at).toISOString(),
      ].join(','),
    ).join('\n')

    c.header('Content-Type', 'text/csv; charset=utf-8')
    c.header('Content-Disposition', 'attachment; filename="audit-log.csv"')
    return c.body(header + csvRows)
  }

  return c.json({ items: rows, total: rows.length })
})

// GET /api/admin/metrics — system counts & eval source breakdown (admin only)
adminRouter.get('/api/admin/metrics', async (c) => {
  const player = c.get('player')
  if (player.role !== 'admin') {
    logDenial(c.env.DB, player.id, c.req.path, 'admin_role_required')
    return c.json({ error: 'Доступ заборонено: потрібна роль адміністратора.', reason: 'admin_role_required' }, 403)
  }

  const counts = await c.env.DB.prepare(`
    SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM game) AS games,
      (SELECT COUNT(*) FROM puzzle) AS puzzles,
      (SELECT COUNT(*) FROM position_eval) AS positions,
      (SELECT COUNT(*) FROM access_denial_log) AS denials
  `).first<{ users: number; games: number; puzzles: number; positions: number; denials: number }>()

  const { results: sources } = await c.env.DB.prepare(
    `SELECT COALESCE(source, 'unknown') AS source, COUNT(*) AS count FROM position_eval GROUP BY source`,
  ).all<{ source: string; count: number }>()

  // Durable analysis queue health: stuck = still non-terminal with an expired lease.
  const queue = await c.env.DB.prepare(`
    SELECT
      COUNT(CASE WHEN status = 'queued' THEN 1 END) AS queued,
      COUNT(CASE WHEN status = 'analyzing' THEN 1 END) AS analyzing,
      COUNT(CASE WHEN status = 'complete' THEN 1 END) AS complete,
      COUNT(CASE WHEN status = 'failed' THEN 1 END) AS failed,
      COUNT(CASE WHEN status = 'analyzing' AND lease_until < ? THEN 1 END) AS stuck
    FROM analysis_job
  `).bind(Date.now()).first<{ queued: number; analyzing: number; complete: number; failed: number; stuck: number }>()

  return c.json({ ...counts, eval_sources: sources || [], queue })
})
