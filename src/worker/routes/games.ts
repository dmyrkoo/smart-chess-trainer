import { Hono } from 'hono'
import { Chess } from 'chess.js'
import type { Context } from '../types.ts'
import {
  hash,
  canAccessGame,
  logDenial,
  normalizeFen,
  zobristHash,
  batchAll,
} from '../types.ts'
import { evaluatePosition, evaluatePositionAsync } from '../../shared/eval-adapter.ts'
import { createEngineForRequest } from '../engine/index.ts'
import {
  drainGame,
  enqueue,
  enqueueStatements,
  failExhausted,
  getJob,
  needsRescue,
  STALE_QUEUED_MS,
  sweep,
  type AnalysisRunner,
} from '../queue/analysis-queue.ts'
import { classifyMove, explainMoveMistake } from '../../shared/classifier.ts'
import { generatePuzzleCandidate } from '../../shared/puzzle-generator.ts'
import { splitMultiPgn } from '../../shared/pgn-parser.ts'
import type {
  GameSummary,
  GameStatus,
  GameAnalysisStatus,
  OwnerColor,
  MoveCategory,
} from '../../shared/sct-types.ts'

export const gamesRouter = new Hono<Context>()

// ── Game Analysis Engine ──────────────────────────────────────────

type EvalMode = 'static' | 'live' | 'wasm'

/**
 * One analysis attempt for a game. Throws on failure; job/game status is owned
 * by the durable queue (src/worker/queue/analysis-queue.ts). Idempotent: evals
 * are upserts, classifications upsert per move, puzzles dedupe per classification.
 */
export async function runAnalysis(
  db: D1Database,
  gameId: string,
  evalMode: EvalMode = 'live',
  stockfishUrl?: string,
  onProgress: () => Promise<void> = async () => {},
): Promise<void> {
  {
    const engine = await createEngineForRequest(evalMode)
    const { results: moves } = await db.prepare(
      'SELECT id, half_move, san, uci, position_before_id, position_after_id FROM game_move WHERE game_id = ? ORDER BY half_move ASC',
    )
      .bind(gameId)
      .all<{
        id: string
        half_move: number
        san: string
        uci: string
        position_before_id: string
        position_after_id: string
      }>()

    if (!moves || moves.length === 0) throw new Error('game has no moves')

    const posIdSet = new Set<string>()
    for (const m of moves) {
      posIdSet.add(m.position_before_id)
      posIdSet.add(m.position_after_id)
    }

    const posIds = Array.from(posIdSet)
    const placeholders = posIds.map(() => '?').join(',')
    const { results: positions } = await db.prepare(
      `SELECT position_id, fen_norm, status, eval_cp, best_move FROM position_eval WHERE position_id IN (${placeholders})`,
    )
      .bind(...posIds)
      .all<{
        position_id: string
        fen_norm: string
        status: string
        eval_cp: number | null
        best_move: string | null
      }>()

    const posMap = new Map<string, { eval_cp: number; best_move: string | null }>()
    const now = Date.now()

    // Cache-first: collect positions that still need evaluation.
    const pending: typeof positions = []
    for (const p of positions || []) {
      if (p.status === 'evaluated' && p.eval_cp !== null) {
        posMap.set(p.position_id, { eval_cp: p.eval_cp, best_move: p.best_move })
      } else {
        pending.push(p)
      }
    }

    // Bounded concurrency + chunked persistence (QR-01): evaluate up to
    // CONCURRENCY positions in parallel and flush each wave to D1, so the
    // status endpoint reports real progress while the request is already done.
    const CONCURRENCY = 6
    const evalOne = async (p: (typeof pending)[number]) => {
      // CPU-bound evaluation shares the isolate with request handlers: yield to
      // the event loop before each position so imports and polls stay responsive.
      await new Promise((resolve) => setTimeout(resolve, 0))
      const evalRes =
        evalMode === 'static'
          ? evaluatePosition(p.fen_norm, 1)
          : evalMode === 'wasm'
            ? await evaluatePositionAsync(p.fen_norm, 2, { mode: 'wasm', engine })
            : await evaluatePositionAsync(p.fen_norm, 2, { timeoutMs: 800, retries: 1, stockfishUrl })
      posMap.set(p.position_id, { eval_cp: evalRes.score_cp, best_move: evalRes.best_move })
      return db.prepare(
        'UPDATE position_eval SET eval_cp = ?, best_move = ?, depth = ?, source = ?, status = ?, evaluated_at = ? WHERE position_id = ?',
      ).bind(evalRes.score_cp, evalRes.best_move, evalRes.depth, evalRes.source ?? null, 'evaluated', now, p.position_id)
    }

    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      const wave = pending.slice(i, i + CONCURRENCY)
      // eslint-disable-next-line no-await-in-loop
      const stmts = await Promise.all(wave.map(evalOne))
      // eslint-disable-next-line no-await-in-loop
      await batchAll(db, stmts)
      // eslint-disable-next-line no-await-in-loop
      await onProgress()
    }

    const classStmts: D1PreparedStatement[] = []
    for (const m of moves) {
      const before = posMap.get(m.position_before_id)
      const after = posMap.get(m.position_after_id)
      if (!before || !after) continue

      const classification = classifyMove({
        halfMove: m.half_move,
        san: m.san,
        uci: m.uci,
        scoreBefore: before.eval_cp,
        scoreAfter: after.eval_cp,
        bestMoveBefore: before.best_move,
      })

      const classId = crypto.randomUUID()
      classStmts.push(
        db.prepare(
          `INSERT INTO move_classification (id, game_move_id, category, eval_loss, created_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(game_move_id) DO UPDATE SET category = excluded.category, eval_loss = excluded.eval_loss`,
        ).bind(classId, m.id, classification.category, classification.evalLoss, now),
      )
    }

    if (classStmts.length > 0) {
      await batchAll(db, classStmts)
    }

    // Generate tactical puzzles from blunders and mistakes (UC-04, FR-09)
    await generatePuzzlesForGame(db, gameId)
  }
}

/**
 * Per-isolate worker pool for the durable queue. Analysis is CPU-bound, so
 * running every import's drain at once starves request handling (imports and
 * status polls stall behind the CPU). At most MAX_ACTIVE_DRAINS jobs run per
 * isolate; other jobs simply stay queued and are pulled by a running drainer,
 * a status/list poll rescue, or the cron sweep. Leases make all paths safe.
 */
export const MAX_ACTIVE_DRAINS = 2
let activeDrains = 0

/**
 * Drains one game's durable job (claim → analyse → complete/retry).
 * Background callers keep pulling further queued jobs while this isolate is
 * warm; `wait: true` (explicit re-analysis) bypasses the pool limit.
 * Returns true when this game's job is complete.
 */
export async function analyzeGame(
  db: D1Database,
  gameId: string,
  evalMode: EvalMode = 'live',
  stockfishUrl?: string,
  { wait = false }: { wait?: boolean } = {},
): Promise<boolean> {
  if (!wait && activeDrains >= MAX_ACTIVE_DRAINS) return false
  activeDrains++
  const run: AnalysisRunner = (id, onProgress) => runAnalysis(db, id, evalMode, stockfishUrl, onProgress)
  try {
    const status = await drainGame(db, gameId, run)
    if (!wait) {
      // Worker loop: keep draining the queue (bounded) instead of leaving work idle.
      for (let i = 0; i < 500; i++) {
        // eslint-disable-next-line no-await-in-loop
        if ((await sweep(db, run, Date.now(), 1)) === 0) break
      }
    }
    return status === 'complete'
  } catch (err) {
    console.error('Analysis queue error for game', gameId, err)
    return false
  } finally {
    activeDrains--
  }
}

function scheduleAnalysis(c: { executionCtx: { waitUntil(promise: Promise<unknown>): void } }, run: Promise<unknown>) {
  try {
    c.executionCtx.waitUntil(run)
  } catch {
    void run
  }
}

export async function generatePuzzlesForGame(db: D1Database, gameId: string): Promise<number> {
  const { results: mistakes } = await db.prepare(`
    SELECT
      mc.id AS classification_id,
      mc.category,
      mc.eval_loss,
      pe_before.fen_norm AS fen_before,
      pe_before.best_move
    FROM game_move gm
    JOIN move_classification mc ON mc.game_move_id = gm.id
    JOIN position_eval pe_before ON pe_before.position_id = gm.position_before_id
    WHERE gm.game_id = ? AND mc.category IN ('blunder', 'mistake')
  `)
    .bind(gameId)
    .all<{
      classification_id: string
      category: string
      eval_loss: number
      fen_before: string
      best_move: string | null
    }>()

  if (!mistakes || mistakes.length === 0) return 0

  const puzzleStmts: D1PreparedStatement[] = []
  const now = Date.now()

  for (const m of mistakes) {
    const candidate = generatePuzzleCandidate(
      m.classification_id,
      m.fen_before,
      m.best_move,
      m.eval_loss,
    )
    if (!candidate) continue

    const puzzleId = crypto.randomUUID()
    puzzleStmts.push(
      db.prepare(`
        INSERT INTO puzzle (id, classification_id, fen, correct_move, difficulty, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(classification_id) DO NOTHING
      `).bind(
        puzzleId,
        candidate.classification_id,
        candidate.fen,
        candidate.correct_move,
        candidate.difficulty,
        now,
      ),
    )
  }

  if (puzzleStmts.length > 0) {
    await batchAll(db, puzzleStmts)
  }
  return puzzleStmts.length
}

// Internal helper: create the game, moves, and positions. Analysis is scheduled
// separately by the route via waitUntil so the HTTP response is not O(n) work.
async function createGame(
  db: D1Database,
  playerId: string,
  pgn: string,
  ownerColor: OwnerColor,
): Promise<{ success: boolean; gameId?: string; summary?: GameSummary; error?: string }> {
  const chess = new Chess()
  try {
    chess.loadPgn(pgn)
  } catch (err) {
    return { success: false, error: (err as Error).message || 'parse_error' }
  }

  const moves = chess.history({ verbose: true })
  if (moves.length === 0) {
    return { success: false, error: 'no_moves_found' }
  }

  const pgnHash = await hash(pgn)
  const existing = await db.prepare(
    'SELECT id FROM game WHERE owner_id = ? AND pgn_hash = ?',
  )
    .bind(playerId, pgnHash)
    .first<{ id: string }>()

  if (existing) {
    return { success: false, error: 'duplicate_pgn', gameId: existing.id }
  }

  const gameId = crypto.randomUUID()
  const now = Date.now()
  const statements: D1PreparedStatement[] = []

  statements.push(
    db.prepare(
      'INSERT INTO game (id, owner_id, pgn, owner_color, status, move_count, pgn_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(gameId, playerId, pgn, ownerColor, 'importing', moves.length, pgnHash, now),
  )

  const startFen = moves[0].before
  const fullMove = Number(startFen.split(' ')[5])
  const firstHalfMove = (fullMove - 1) * 2 + (moves[0].color === 'w' ? 1 : 2)
  const posStatements: D1PreparedStatement[] = []
  const moveStatements: D1PreparedStatement[] = []

  const initialFenNorm = normalizeFen(startFen)
  // Hash every position in parallel: one await instead of one per ply keeps the
  // import fast even when the isolate is busy with background analysis (QR-01).
  const afterNorms = moves.map((m) => normalizeFen(m.after))
  const [initialHash, ...afterHashes] = await Promise.all([initialFenNorm, ...afterNorms].map((f) => hash(f)))
  const initialPosId = 'pos_' + initialHash.slice(0, 32)
  posStatements.push(
    db.prepare(
      'INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, status) VALUES (?, ?, ?, ?) ON CONFLICT(fen_norm) DO NOTHING',
    ).bind(initialPosId, initialFenNorm, zobristHash(initialFenNorm), 'pending'),
  )

  let prevPosId = initialPosId

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i]
    const fenAfterNorm = afterNorms[i]
    const afterPosId = 'pos_' + afterHashes[i].slice(0, 32)

    posStatements.push(
      db.prepare(
        'INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, status) VALUES (?, ?, ?, ?) ON CONFLICT(fen_norm) DO NOTHING',
      ).bind(afterPosId, fenAfterNorm, zobristHash(fenAfterNorm), 'pending'),
    )

    const moveId = crypto.randomUUID()
    const uci = `${m.from}${m.to}${m.promotion || ''}`
    moveStatements.push(
      db.prepare(
        'INSERT INTO game_move (id, game_id, half_move, san, uci, position_before_id, position_after_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(moveId, gameId, firstHalfMove + i, m.san, uci, prevPosId, afterPosId, now),
    )

    prevPosId = afterPosId
  }

  // The durable job row lands in the same batch as the game, so an import can
  // never exist without a queue entry (QR-01: nothing is lost if waitUntil dies).
  await batchAll(db, [...statements, ...posStatements, ...moveStatements, ...enqueueStatements(db, gameId, now)])

  const summary = await db.prepare(`
    SELECT
      g.id,
      g.pgn,
      g.owner_color,
      CASE g.status WHEN 'importing' THEN 'queued' ELSE g.status END AS status,
      g.move_count,
      g.created_at,
      COUNT(CASE WHEN mc.category = 'blunder' THEN 1 END) AS blunders,
      COUNT(CASE WHEN mc.category = 'mistake' THEN 1 END) AS mistakes,
      COUNT(CASE WHEN mc.category = 'inaccuracy' THEN 1 END) AS inaccuracies,
      COUNT(DISTINCT pz.id) AS puzzle_count
    FROM game g
    LEFT JOIN game_move gm ON gm.game_id = g.id
    LEFT JOIN move_classification mc ON mc.game_move_id = gm.id
    LEFT JOIN puzzle pz ON pz.classification_id = mc.id
    WHERE g.id = ? AND g.owner_id = ?
    GROUP BY g.id
  `)
    .bind(gameId, playerId)
    .first<GameSummary>()

  return { success: true, gameId, summary: summary || undefined }
}

// ── Routes ────────────────────────────────────────────────────────

// POST /api/games/import
gamesRouter.post('/api/games/import', async (c) => {
  const player = c.get('player')
  let body: { pgn?: string; color?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Невалідний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }

  const pgn = body.pgn?.trim()
  if (!pgn) {
    return c.json({ error: 'PGN не може бути порожнім.', field: 'pgn', reason: 'empty_pgn' }, 400)
  }

  if (pgn.length >= 10 * 1024 * 1024) {
    return c.json({ error: 'Розмір PGN перевищує ліміт 10 МБ.', field: 'pgn', reason: 'max_size_exceeded' }, 413)
  }

  const ownerColor: OwnerColor = body.color === 'b' ? 'b' : 'w'

  const res = await createGame(c.env.DB, player.id, pgn, ownerColor)
  if (!res.success) {
    if (res.error === 'duplicate_pgn') {
      return c.json({ error: 'Цю партію вже було імпортовано раніше.', field: 'pgn', reason: 'duplicate_pgn', game_id: res.gameId }, 409)
    }
    return c.json({ error: 'Невалідний формат PGN або немає ходів.', field: 'pgn', reason: res.error }, 400)
  }

  // QR-01: return immediately; the durable job is drained in the background.
  if (res.gameId) {
    scheduleAnalysis(c, analyzeGame(c.env.DB, res.gameId, c.env.EVAL_MODE ?? 'live', c.env.STOCKFISH_URL))
  }

  return c.json(res.summary, 201)
})

// POST /api/games/import-batch — Multi-PGN Import
gamesRouter.post('/api/games/import-batch', async (c) => {
  const player = c.get('player')
  let body: { pgn?: string; color?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Невалідний JSON у запиті.' }, 400)
  }

  const pgn = body.pgn?.trim()
  if (!pgn) {
    return c.json({ error: 'PGN рядок порожній.' }, 400)
  }

  const ownerColor: OwnerColor = body.color === 'b' ? 'b' : 'w'
  const gamesList = splitMultiPgn(pgn)

  if (gamesList.length === 0) {
    return c.json({ error: 'Партій у файлі не знайдено.' }, 400)
  }

  const results: GameSummary[] = []
  let duplicates = 0
  let failed = 0

  for (const singlePgn of gamesList) {
    const res = await createGame(c.env.DB, player.id, singlePgn, ownerColor)
    if (res.success && res.summary) {
      results.push(res.summary)
      if (res.gameId) {
        scheduleAnalysis(c, analyzeGame(c.env.DB, res.gameId, c.env.EVAL_MODE ?? 'live', c.env.STOCKFISH_URL))
      }
    } else if (res.error === 'duplicate_pgn') {
      duplicates++
    } else {
      failed++
    }
  }

  return c.json({
    total_found: gamesList.length,
    imported_count: results.length,
    duplicates_count: duplicates,
    failed_count: failed,
    games: results,
  })
})

// GET /api/games
gamesRouter.get('/api/games', async (c) => {
  const player = c.get('player')
  const url = new URL(c.req.url)
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 200)
  const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0)

  // The games list is what the UI polls while analyses run, so it also rescues
  // this player's orphaned jobs (same rule as the status endpoint).
  const now = Date.now()
  const { results: stale } = await c.env.DB.prepare(
    `SELECT j.game_id FROM analysis_job j JOIN game g ON g.id = j.game_id
     WHERE g.owner_id = ?
       AND ((j.status = 'queued' AND j.updated_at <= ?) OR (j.status = 'analyzing' AND j.lease_until < ?))
     LIMIT 5`,
  ).bind(player.id, now - STALE_QUEUED_MS, now).all<{ game_id: string }>()
  if (stale && stale.length > 0) {
    scheduleAnalysis(
      c,
      failExhausted(c.env.DB).then(() =>
        Promise.all(stale.map((r) => analyzeGame(c.env.DB, r.game_id, c.env.EVAL_MODE ?? 'live', c.env.STOCKFISH_URL))),
      ),
    )
  }

  const totalRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS total FROM game WHERE owner_id = ?',
  ).bind(player.id).first<{ total: number }>()
  const total = totalRow?.total ?? 0

  const { results } = await c.env.DB.prepare(`
    SELECT
      g.id,
      g.pgn,
      g.owner_color,
      CASE g.status WHEN 'importing' THEN 'queued' ELSE g.status END AS status,
      g.move_count,
      g.created_at,
      COUNT(CASE WHEN mc.category = 'blunder' THEN 1 END) AS blunders,
      COUNT(CASE WHEN mc.category = 'mistake' THEN 1 END) AS mistakes,
      COUNT(CASE WHEN mc.category = 'inaccuracy' THEN 1 END) AS inaccuracies,
      COUNT(DISTINCT pz.id) AS puzzle_count
    FROM game g
    LEFT JOIN game_move gm ON gm.game_id = g.id
    LEFT JOIN move_classification mc ON mc.game_move_id = gm.id
    LEFT JOIN puzzle pz ON pz.classification_id = mc.id
    WHERE g.owner_id = ?
    GROUP BY g.id
    ORDER BY g.created_at DESC
    LIMIT ? OFFSET ?
  `)
    .bind(player.id, limit, offset)
    .all<GameSummary>()

  return c.json({ items: results || [], total, limit, offset })
})

// GET /api/games/:id
gamesRouter.get('/api/games/:id', async (c) => {
  const player = c.get('player')
  const id = c.req.param('id')
  const game = await c.env.DB.prepare(
    'SELECT id, owner_id FROM game WHERE id = ?',
  )
    .bind(id)
    .first<{ id: string; owner_id: string }>()

  if (!game) {
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  if (!(await canAccessGame(c.env.DB, player, game.owner_id))) {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_game_access')
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  const summary = await c.env.DB.prepare(`
    SELECT
      g.id,
      g.pgn,
      g.owner_color,
      CASE g.status WHEN 'importing' THEN 'queued' ELSE g.status END AS status,
      g.move_count,
      g.created_at,
      COUNT(CASE WHEN mc.category = 'blunder' THEN 1 END) AS blunders,
      COUNT(CASE WHEN mc.category = 'mistake' THEN 1 END) AS mistakes,
      COUNT(CASE WHEN mc.category = 'inaccuracy' THEN 1 END) AS inaccuracies,
      COUNT(DISTINCT pz.id) AS puzzle_count
    FROM game g
    LEFT JOIN game_move gm ON gm.game_id = g.id
    LEFT JOIN move_classification mc ON mc.game_move_id = gm.id
    LEFT JOIN puzzle pz ON pz.classification_id = mc.id
    WHERE g.id = ?
    GROUP BY g.id
  `)
    .bind(id)
    .first<GameSummary>()

  return c.json(summary)
})

// GET /api/games/:id/moves
gamesRouter.get('/api/games/:id/moves', async (c) => {
  const player = c.get('player')
  const id = c.req.param('id')

  const game = await c.env.DB.prepare(
    'SELECT id, owner_id FROM game WHERE id = ?',
  )
    .bind(id)
    .first<{ id: string; owner_id: string }>()

  if (!game) {
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  if (!(await canAccessGame(c.env.DB, player, game.owner_id))) {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_moves_access')
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  const { results } = await c.env.DB.prepare(`
    SELECT
      gm.id,
      gm.half_move,
      gm.san,
      gm.uci,
      mc.category,
      mc.eval_loss,
      pe_after.eval_cp,
      pe_before.best_move,
      pe_before.fen_norm AS fen_before
    FROM game_move gm
    LEFT JOIN move_classification mc ON mc.game_move_id = gm.id
    LEFT JOIN position_eval pe_after ON pe_after.position_id = gm.position_after_id
    LEFT JOIN position_eval pe_before ON pe_before.position_id = gm.position_before_id
    WHERE gm.game_id = ?
    ORDER BY gm.half_move ASC
  `)
    .bind(id)
    .all<{
      id: string
      half_move: number
      san: string
      uci: string
      category?: MoveCategory
      eval_loss?: number
      eval_cp?: number | null
      best_move?: string | null
      fen_before: string
    }>()

  return c.json((results || []).map((m) => ({
    ...m,
    explanation: m.category
      ? explainMoveMistake({
        san: m.san,
        category: m.category,
        evalLoss: m.eval_loss ?? 0,
        bestMoveBefore: m.best_move ?? null,
        fenBefore: m.fen_before,
      })
      : null,
  })))
})

// GET /api/games/:id/status
gamesRouter.get('/api/games/:id/status', async (c) => {
  const player = c.get('player')
  const id = c.req.param('id')
  const game = await c.env.DB.prepare(
    'SELECT id, owner_id, status, move_count FROM game WHERE id = ?',
  )
    .bind(id)
    .first<{ id: string; owner_id: string; status: GameStatus; move_count: number }>()

  if (!game) {
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  if (!(await canAccessGame(c.env.DB, player, game.owner_id))) {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_status_access')
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  const counts = await c.env.DB.prepare(`
    SELECT
      COUNT(DISTINCT pe.position_id) AS positions_total,
      COUNT(DISTINCT CASE WHEN pe.status = 'evaluated' THEN pe.position_id END) AS positions_evaluated,
      COUNT(DISTINCT CASE WHEN pe.status != 'evaluated' THEN pe.position_id END) AS positions_unevaluated
    FROM (
      SELECT position_before_id AS position_id FROM game_move WHERE game_id = ?
      UNION
      SELECT position_after_id AS position_id FROM game_move WHERE game_id = ?
    ) gm
    JOIN position_eval pe ON pe.position_id = gm.position_id
  `)
    .bind(id, id)
    .first<{
      positions_total: number
      positions_evaluated: number
      positions_unevaluated: number
    }>()

  // Self-healing queue: an orphaned queued job or an expired lease is taken
  // over by this poll (the original waitUntil may have died with its isolate).
  const job = await getJob(c.env.DB, id)
  if (job && needsRescue(job)) {
    scheduleAnalysis(
      c,
      failExhausted(c.env.DB).then(() =>
        analyzeGame(c.env.DB, id, c.env.EVAL_MODE ?? 'live', c.env.STOCKFISH_URL),
      ),
    )
  }

  const statusPayload: GameAnalysisStatus = {
    game_id: game.id,
    status: job?.status ?? (game.status === 'importing' ? 'queued' : game.status),
    move_count: game.move_count,
    positions_total: counts?.positions_total ?? 0,
    positions_evaluated: counts?.positions_evaluated ?? 0,
    positions_unevaluated: counts?.positions_unevaluated ?? 0,
  }
  return c.json(statusPayload)
})

// POST /api/games/:id/analyze
gamesRouter.post('/api/games/:id/analyze', async (c) => {
  const player = c.get('player')
  const id = c.req.param('id')
  const game = await c.env.DB.prepare(
    'SELECT id, owner_id FROM game WHERE id = ?',
  )
    .bind(id)
    .first<{ id: string; owner_id: string }>()

  if (!game || game.owner_id !== player.id) {
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  await enqueue(c.env.DB, id, Date.now(), { reset: true })
  const ok = await analyzeGame(c.env.DB, id, c.env.EVAL_MODE ?? 'live', c.env.STOCKFISH_URL, { wait: true })
  if (!ok) {
    return c.json({ error: 'Помилка аналізу партії.', field: 'game', reason: 'analysis_failed' }, 500)
  }

  const finalSummary = await c.env.DB.prepare(`
    SELECT
      g.id,
      g.pgn,
      g.owner_color,
      CASE g.status WHEN 'importing' THEN 'queued' ELSE g.status END AS status,
      g.move_count,
      g.created_at,
      COUNT(CASE WHEN mc.category = 'blunder' THEN 1 END) AS blunders,
      COUNT(CASE WHEN mc.category = 'mistake' THEN 1 END) AS mistakes,
      COUNT(CASE WHEN mc.category = 'inaccuracy' THEN 1 END) AS inaccuracies,
      COUNT(DISTINCT pz.id) AS puzzle_count
    FROM game g
    LEFT JOIN game_move gm ON gm.game_id = g.id
    LEFT JOIN move_classification mc ON mc.game_move_id = gm.id
    LEFT JOIN puzzle pz ON pz.classification_id = mc.id
    WHERE g.id = ? AND g.owner_id = ?
    GROUP BY g.id
  `)
    .bind(id, player.id)
    .first<GameSummary>()

  return c.json(finalSummary)
})

// DELETE /api/games/:id — owner-only delete (cascades moves, classifications, puzzles, attempts)
gamesRouter.delete('/api/games/:id', async (c) => {
  const player = c.get('player')
  const id = c.req.param('id')
  const game = await c.env.DB.prepare('SELECT id, owner_id FROM game WHERE id = ?')
    .bind(id)
    .first<{ id: string; owner_id: string }>()

  if (!game) {
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }
  if (game.owner_id !== player.id && player.role !== 'admin') {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_game_delete')
    return c.json({ error: 'Партію не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  await c.env.DB.prepare('DELETE FROM game WHERE id = ?').bind(id).run()
  return c.json({ deleted: true, id })
})
