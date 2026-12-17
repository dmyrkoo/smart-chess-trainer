// Durable analysis queue on D1 (QR-01 at scale).
//
// One row per game in `analysis_job`. Workers claim a job with a single
// conditional UPDATE … RETURNING (exactly one winner), hold a lease while they
// analyse, and either complete it or release it for a retry. Expired leases
// (crashed isolate, restarted dev server, cancelled waitUntil) are reclaimed by
// whoever drains next: the import's waitUntil, a status poll, or the cron sweep.

export type JobStatus = 'queued' | 'analyzing' | 'complete' | 'failed'

export interface AnalysisJob {
  game_id: string
  status: JobStatus
  attempts: number
  max_attempts: number
  lease_until: number | null
  last_error: string | null
  created_at: number
  updated_at: number
}

export const LEASE_MS = 60_000
export const MAX_ATTEMPTS = 3
/** A queued job untouched for this long is considered orphaned and drained by status polls. */
export const STALE_QUEUED_MS = 5_000

/** game.status keeps its legacy CHECK set; 'importing' is the stored form of 'queued'. */
const GAME_STATUS_FOR: Record<JobStatus, string> = {
  queued: 'importing',
  analyzing: 'analyzing',
  complete: 'complete',
  failed: 'failed',
}

export const ANALYSIS_JOB_TABLE_SQL = `CREATE TABLE IF NOT EXISTS analysis_job (
  game_id TEXT PRIMARY KEY REFERENCES game(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','analyzing','complete','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT ${MAX_ATTEMPTS},
  lease_until INTEGER,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`

/** Statements that create the job row for a freshly inserted game (use inside the import batch). */
export function enqueueStatements(db: D1Database, gameId: string, now: number): D1PreparedStatement[] {
  return [
    db.prepare(
      `INSERT INTO analysis_job (game_id, status, attempts, max_attempts, created_at, updated_at)
       VALUES (?, 'queued', 0, ?, ?, ?)
       ON CONFLICT(game_id) DO NOTHING`,
    ).bind(gameId, MAX_ATTEMPTS, now, now),
  ]
}

/** Idempotent enqueue. With `reset`, a finished/failed job is queued again with fresh attempts. */
export async function enqueue(
  db: D1Database,
  gameId: string,
  now = Date.now(),
  { reset = false }: { reset?: boolean } = {},
): Promise<void> {
  if (reset) {
    await db.batch([
      db.prepare(
        `INSERT INTO analysis_job (game_id, status, attempts, max_attempts, created_at, updated_at)
         VALUES (?, 'queued', 0, ?, ?, ?)
         ON CONFLICT(game_id) DO UPDATE SET status = 'queued', attempts = 0, lease_until = NULL,
           last_error = NULL, updated_at = excluded.updated_at`,
      ).bind(gameId, MAX_ATTEMPTS, now, now),
      db.prepare('UPDATE game SET status = ? WHERE id = ?').bind(GAME_STATUS_FOR.queued, gameId),
    ])
    return
  }
  await db.batch(enqueueStatements(db, gameId, now))
}

export async function getJob(db: D1Database, gameId: string): Promise<AnalysisJob | null> {
  return db.prepare('SELECT * FROM analysis_job WHERE game_id = ?').bind(gameId).first<AnalysisJob>()
}

/**
 * Claims a job: queued, or analyzing with an expired lease and attempts left.
 * The conditional UPDATE is atomic, so concurrent callers get exactly one winner.
 */
export async function claim(
  db: D1Database,
  gameId: string,
  now = Date.now(),
  leaseMs = LEASE_MS,
): Promise<AnalysisJob | null> {
  const job = await db.prepare(
    `UPDATE analysis_job
       SET status = 'analyzing', attempts = attempts + 1, lease_until = ?, updated_at = ?
     WHERE game_id = ?
       AND attempts < max_attempts
       AND (status = 'queued' OR (status = 'analyzing' AND lease_until < ?))
     RETURNING *`,
  ).bind(now + leaseMs, now, gameId, now).first<AnalysisJob>()
  if (job) {
    await db.prepare('UPDATE game SET status = ? WHERE id = ?').bind(GAME_STATUS_FOR.analyzing, gameId).run()
  }
  return job
}

/** Pushes the lease forward while a long analysis is still making progress. */
export async function heartbeat(db: D1Database, gameId: string, now = Date.now(), leaseMs = LEASE_MS) {
  await db.prepare(
    `UPDATE analysis_job SET lease_until = ?, updated_at = ? WHERE game_id = ? AND status = 'analyzing'`,
  ).bind(now + leaseMs, now, gameId).run()
}

export async function complete(db: D1Database, gameId: string, now = Date.now()): Promise<void> {
  await db.batch([
    db.prepare(
      `UPDATE analysis_job SET status = 'complete', lease_until = NULL, last_error = NULL, updated_at = ?
       WHERE game_id = ?`,
    ).bind(now, gameId),
    db.prepare('UPDATE game SET status = ? WHERE id = ?').bind(GAME_STATUS_FOR.complete, gameId),
  ])
}

/** Releases a failed attempt: back to the queue while attempts remain, otherwise terminal 'failed'. */
export async function fail(db: D1Database, gameId: string, error: string, now = Date.now()): Promise<JobStatus> {
  const row = await db.prepare(
    `UPDATE analysis_job
       SET status = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
           lease_until = NULL, last_error = ?, updated_at = ?
     WHERE game_id = ?
     RETURNING status`,
  ).bind(error.slice(0, 500), now, gameId).first<{ status: JobStatus }>()
  const status = row?.status ?? 'failed'
  await db.prepare('UPDATE game SET status = ? WHERE id = ?').bind(GAME_STATUS_FOR[status], gameId).run()
  return status
}

/** Marks jobs whose lease expired on their last attempt as failed (no attempts left to reclaim). */
export async function failExhausted(db: D1Database, now = Date.now()): Promise<number> {
  const { results } = await db.prepare(
    `UPDATE analysis_job
       SET status = 'failed', lease_until = NULL, updated_at = ?,
           last_error = COALESCE(last_error, 'lease expired after the last attempt')
     WHERE status = 'analyzing' AND lease_until < ? AND attempts >= max_attempts
     RETURNING game_id`,
  ).bind(now, now).all<{ game_id: string }>()
  for (const r of results || []) {
    await db.prepare('UPDATE game SET status = ? WHERE id = ?').bind(GAME_STATUS_FOR.failed, r.game_id).run()
  }
  return (results || []).length
}

export type AnalysisRunner = (gameId: string, onProgress: () => Promise<void>) => Promise<void>

/**
 * Processes one game until it is terminal or another worker owns it.
 * Retries happen inline (up to max_attempts) so a single waitUntil finishes the job.
 */
export async function drainGame(db: D1Database, gameId: string, run: AnalysisRunner): Promise<JobStatus | null> {
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const job = await claim(db, gameId)
    if (!job) break
    try {
      await run(gameId, () => heartbeat(db, gameId))
      await complete(db, gameId)
      return 'complete'
    } catch (err) {
      const status = await fail(db, gameId, (err as Error)?.message || String(err))
      if (status === 'failed') return 'failed'
    }
  }
  return (await getJob(db, gameId))?.status ?? null
}

/** True when a status poll should take over this job (orphaned queue entry or expired lease). */
export function needsRescue(job: AnalysisJob, now = Date.now()): boolean {
  if (job.status === 'queued') return now - job.updated_at >= STALE_QUEUED_MS
  if (job.status === 'analyzing') return (job.lease_until ?? 0) < now
  return false
}

/** Cron/maintenance sweep: fail exhausted jobs, then drain up to `limit` runnable ones. */
export async function sweep(db: D1Database, run: AnalysisRunner, now = Date.now(), limit = 10): Promise<number> {
  await failExhausted(db, now)
  const { results } = await db.prepare(
    `SELECT game_id FROM analysis_job
     WHERE attempts < max_attempts
       AND (status = 'queued' OR (status = 'analyzing' AND lease_until < ?))
     ORDER BY updated_at ASC LIMIT ?`,
  ).bind(now, limit).all<{ game_id: string }>()
  let processed = 0
  for (const r of results || []) {
    await drainGame(db, r.game_id, run)
    processed++
  }
  return processed
}
