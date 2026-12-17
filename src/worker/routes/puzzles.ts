import { Hono } from 'hono'
import { Chess } from 'chess.js'
import type { Context } from '../types.ts'
import { canAccessGame, hash, logDenial } from '../types.ts'
import {
  calculateNextReview,
  calculateSM2,
  categorizeScheduleBucket,
  type SM2Rating,
  type RepetitionAlgorithm,
} from '../../shared/repetition.ts'
import { parsePuzzleBook } from '../../shared/puzzle-book.ts'
import type { PuzzleView, MoveCategory } from '../../shared/sct-types.ts'
import { rankPuzzlesForPlayer } from './foryou.ts'

export const puzzlesRouter = new Hono<Context>()

const MAX_BOOK_PGN_BYTES = 10 * 1024 * 1024
const MAX_BOOK_PUZZLES = 2000

/**
 * Resolve the user who owns a puzzle. Analysis puzzles inherit the game owner;
 * imported book puzzles carry their own owner_id.
 */
async function resolvePuzzleOwner(
  db: D1Database,
  puzzleId: string,
): Promise<{ ownerId: string; correctMove: string; solutionLine: string | null; fen: string; origin: string } | null> {
  const row = await db.prepare(
    `SELECT p.correct_move, p.solution_line, p.fen, p.origin, p.owner_id AS puzzle_owner_id,
            g.owner_id AS game_owner_id
     FROM puzzle p
     LEFT JOIN move_classification mc ON mc.id = p.classification_id
     LEFT JOIN game_move gm ON gm.id = mc.game_move_id
     LEFT JOIN game g ON g.id = gm.game_id
     WHERE p.id = ?`,
  )
    .bind(puzzleId)
    .first<{
      correct_move: string
      solution_line: string | null
      fen: string
      origin: string
      puzzle_owner_id: string | null
      game_owner_id: string | null
    }>()

  if (!row) return null
  const ownerId = row.origin === 'book' ? row.puzzle_owner_id : row.game_owner_id
  if (!ownerId) return null
  return {
    ownerId,
    correctMove: row.correct_move,
    solutionLine: row.solution_line ?? null,
    fen: row.fen,
    origin: row.origin,
  }
}

/**
 * Validate a UCI answer against the puzzle position.
 * Returns true when the move is legal in the puzzle's FEN.
 */
function isLegalUci(fen: string, uci: string): boolean {
  try {
    const chess = new Chess(fen)
    const from = uci.slice(0, 2)
    const to = uci.slice(2, 4)
    const promotion = uci.length > 4 ? uci[4] : undefined
    const move = chess.move({
      from: from as never,
      to: to as never,
      promotion: promotion as never,
    })
    return Boolean(move)
  } catch {
    return false
  }
}

function toPuzzleView(r: {
  id: string
  fen: string
  difficulty: number
  origin: string
  title?: string | null
  theme?: string | null
  game_id?: string | null
  half_move?: number | null
  category?: MoveCategory | null
  attempts: number
  solved: number
  next_review_at: number | null
}): PuzzleView {
  return {
    id: r.id,
    fen: r.fen,
    difficulty: r.difficulty,
    origin: r.origin === 'book' ? 'book' : 'analysis',
    title: r.title ?? null,
    theme: r.theme ?? null,
    solved: Boolean(r.solved),
    attempts: r.attempts,
    next_review_at: r.next_review_at,
    game_id: r.game_id ?? null,
    half_move: r.half_move ?? null,
    category: (r.category ?? 'book') as MoveCategory,
  }
}

// POST /api/puzzles/import-book — import a PGN puzzle book (D-12 / book feature)
puzzlesRouter.post('/api/puzzles/import-book', async (c) => {
  const player = c.get('player')

  let body: { pgn?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Некоректний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }

  const pgn = body.pgn?.trim()
  if (!pgn) {
    return c.json({ error: 'PGN книги не може бути порожнім.', field: 'pgn', reason: 'empty_pgn' }, 400)
  }
  if (pgn.length > MAX_BOOK_PGN_BYTES) {
    return c.json({ error: 'Розмір книги перевищує ліміт 10 МБ.', field: 'pgn', reason: 'max_size_exceeded' }, 413)
  }

  const parsed = parsePuzzleBook(pgn)
  if (parsed.puzzles.length > MAX_BOOK_PUZZLES) {
    return c.json(
      {
        error: `Книга містить забагато вправ (максимум ${MAX_BOOK_PUZZLES}).`,
        field: 'pgn',
        reason: 'too_many_puzzles',
      },
      400,
    )
  }
  if (parsed.puzzles.length === 0) {
    return c.json(
      {
        error: 'У книзі не знайдено вправ. Потрібні PGN з [SetUp "1"] та [FEN "..."] і ходами-розв’язками.',
        field: 'pgn',
        reason: 'no_puzzles_found',
        invalid: parsed.invalid.slice(0, 20),
      },
      400,
    )
  }

  const candidates: Array<{
    id: string
    ownerId: string
    sourceHash: string
    fen: string
    correctMove: string
    solutionLine: string
    title: string
    theme: string | null
    difficulty: number
    createdAt: number
  }> = []
  const now = Date.now()

  for (const p of parsed.puzzles) {
    const sourceHash = await hash(`${p.fen_norm}|${p.correct_move}`)
    candidates.push({
      id: crypto.randomUUID(),
      ownerId: player.id,
      sourceHash,
      fen: p.fen,
      correctMove: p.correct_move,
      solutionLine: p.solution_line,
      title: p.title,
      theme: p.theme,
      difficulty: p.difficulty,
      createdAt: now,
    })
  }

  // Dedupe against existing book puzzles for this owner.
  const existing = new Set<string>()
  const hashes = Array.from(new Set(candidates.map((x) => x.sourceHash)))
  for (let i = 0; i < hashes.length; i += 50) {
    const chunk = hashes.slice(i, i + 50)
    const placeholders = chunk.map(() => '?').join(',')
    const { results } = await c.env.DB.prepare(
      `SELECT source_pgn_hash FROM puzzle
       WHERE owner_id = ? AND origin = 'book' AND source_pgn_hash IN (${placeholders})`,
    )
      .bind(player.id, ...chunk)
      .all<{ source_pgn_hash: string }>()
    for (const row of results || []) existing.add(row.source_pgn_hash)
  }

  const fresh = candidates.filter((x) => !existing.has(x.sourceHash))
  const stmts = fresh.map((x) =>
    c.env.DB.prepare(`
      INSERT INTO puzzle (
        id, classification_id, owner_id, origin, source_pgn_hash, title, theme,
        solution_line, fen, correct_move, difficulty, created_at
      ) VALUES (?, NULL, ?, 'book', ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      x.id,
      x.ownerId,
      x.sourceHash,
      x.title,
      x.theme,
      x.solutionLine,
      x.fen,
      x.correctMove,
      x.difficulty,
      x.createdAt,
    ),
  )

  for (let i = 0; i < stmts.length; i += 100) {
    await c.env.DB.batch(stmts.slice(i, i + 100))
  }

  return c.json({
    total_found: parsed.puzzles.length + parsed.invalid.length,
    imported_count: fresh.length,
    duplicates_count: candidates.length - fresh.length,
    invalid_count: parsed.invalid.length,
    invalid: parsed.invalid.slice(0, 20),
  })
})

// GET /api/games/:id/puzzles
puzzlesRouter.get('/api/games/:id/puzzles', async (c) => {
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
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_puzzles_access')
    return c.json({ error: 'Доступ заборонено.', field: 'id', reason: 'access_denied' }, 403)
  }

  const { results } = await c.env.DB.prepare(`
    SELECT
      p.id,
      p.fen,
      p.difficulty,
      p.origin,
      p.title,
      p.theme,
      gm.game_id,
      gm.half_move,
      mc.category,
      COUNT(CASE WHEN pa.kind = 'answer' THEN 1 END) AS attempts,
      MAX(CASE WHEN pa.is_correct = 1 THEN 1 ELSE 0 END) AS solved,
      MIN(pa.next_review_at) AS next_review_at
    FROM puzzle p
    JOIN move_classification mc ON mc.id = p.classification_id
    JOIN game_move gm ON gm.id = mc.game_move_id
    LEFT JOIN puzzle_attempt pa ON pa.puzzle_id = p.id AND pa.user_id = ?
    WHERE gm.game_id = ?
    GROUP BY p.id
    ORDER BY gm.half_move ASC
  `)
    .bind(player.id, id)
    .all<{
      id: string
      fen: string
      difficulty: number
      origin: string
      title: string | null
      theme: string | null
      game_id: string
      half_move: number
      category: MoveCategory
      attempts: number
      solved: number
      next_review_at: number | null
    }>()

  // correct_move is intentionally omitted: the answer must not leak before an attempt.
  return c.json((results || []).map(toPuzzleView))
})

// POST /api/puzzles/:id/attempt
puzzlesRouter.post('/api/puzzles/:id/attempt', async (c) => {
  const player = c.get('player')
  const puzzleId = c.req.param('id')
  let body: {
    answer?: string
    ply?: number
    algorithm?: RepetitionAlgorithm
    rating?: SM2Rating
  }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Некоректний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }

  const answer = body.answer?.trim()
  if (!answer) {
    return c.json({ error: 'Відповідь не може бути порожньою.', field: 'answer', reason: 'empty_answer' }, 400)
  }

  // Resolve puzzle -> game and enforce ownership / trainer access (D-01 IDOR fix).
  const puzzle = await resolvePuzzleOwner(c.env.DB, puzzleId)
  if (!puzzle) {
    return c.json({ error: 'Вправу не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  if (!(await canAccessGame(c.env.DB, player, puzzle.ownerId))) {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_puzzle_attempt')
    return c.json({ error: 'Доступ заборонено.', field: 'id', reason: 'access_denied' }, 403)
  }

  // Validate UCI format (D-10).
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(answer)) {
    return c.json(
      { error: 'Відповідь має бути в форматі UCI (напр. e2e4).', field: 'answer', reason: 'invalid_uci_format' },
      400,
    )
  }

  // Multi-move solution line support: replay prior plies to get the current board FEN.
  const movesLine = puzzle.solutionLine
    ? puzzle.solutionLine.trim().split(/\s+/).filter(Boolean)
    : [puzzle.correctMove]
  const ply = Number.isInteger(body.ply) && (body.ply as number) >= 0 ? (body.ply as number) : 0
  if (ply >= movesLine.length) {
    return c.json(
      { error: 'Некоректний індекс ходу у вправі.', field: 'ply', reason: 'invalid_ply' },
      400,
    )
  }

  const board = new Chess(puzzle.fen)
  for (let i = 0; i < ply; i++) {
    const step = movesLine[i]
    board.move({
      from: step.slice(0, 2) as never,
      to: step.slice(2, 4) as never,
      promotion: (step[4] || undefined) as never,
    })
  }
  const currentFen = board.fen()

  if (!isLegalUci(currentFen, answer)) {
    return c.json(
      { error: 'Цей хід неможливий у даній позиції.', field: 'answer', reason: 'illegal_move' },
      400,
    )
  }

  const expectedMove = movesLine[ply]
  const isCorrect = answer.toLowerCase() === expectedMove.toLowerCase()

  // If the client explicitly stepped via `ply` in a multi-move puzzle and there
  // are still player plies left after opponent's reply, play opponent's reply
  // and return `completed: false` without finalizing schedule yet.
  // When `body.ply === undefined`, grade the first move directly (conformance).
  if (body.ply !== undefined && isCorrect && !body.rating && ply + 1 < movesLine.length) {
    board.move({
      from: expectedMove.slice(0, 2) as never,
      to: expectedMove.slice(2, 4) as never,
      promotion: (expectedMove[4] || undefined) as never,
    })
    const opponentMove = movesLine[ply + 1]
    board.move({
      from: opponentMove.slice(0, 2) as never,
      to: opponentMove.slice(2, 4) as never,
      promotion: (opponentMove[4] || undefined) as never,
    })
    const hasMorePlayerMoves = ply + 2 < movesLine.length
    if (hasMorePlayerMoves) {
      return c.json({
        correct: true,
        completed: false,
        correct_move: expectedMove,
        opponent_move: opponentMove,
        next_ply: ply + 2,
        next_fen: board.fen(),
      })
    }
  }
  const algorithm: RepetitionAlgorithm = body.algorithm === 'sm2' ? 'sm2' : 'leitner'
  // Rating submissions are not new answer attempts (D-04 avg_attempts fix).
  const kind = body.rating ? 'rating' : 'answer'
  const now = Date.now()

  // Fetch attempt history for this puzzle & user
  const latestAttempt = await c.env.DB.prepare(`
    SELECT is_correct, algorithm, ease_factor, repetitions, interval_days
    FROM puzzle_attempt
    WHERE puzzle_id = ? AND user_id = ?
    ORDER BY attempt_at DESC
    LIMIT 1
  `)
    .bind(puzzleId, player.id)
    .first<{
      is_correct: number
      algorithm?: string
      ease_factor?: number
      repetitions?: number
      interval_days?: number
    }>()

  let nextReviewAt: number
  let easeFactor = latestAttempt?.ease_factor ?? 2.5
  let repetitions = latestAttempt?.repetitions ?? 0
  let intervalDays = latestAttempt?.interval_days ?? 1

  if (algorithm === 'sm2') {
    // SM-2 algorithm: user can provide explicit rating or infer from isCorrect
    const rating: SM2Rating = body.rating || (isCorrect ? 'good' : 'again')
    const sm2Result = calculateSM2(rating, {
      repetitions,
      easeFactor,
      intervalDays,
    }, now)

    nextReviewAt = sm2Result.nextReviewAt
    easeFactor = sm2Result.easeFactor
    repetitions = sm2Result.repetitions
    intervalDays = sm2Result.intervalDays
  } else {
    // Leitner algorithm
    const history = await c.env.DB.prepare(
      "SELECT is_correct FROM puzzle_attempt WHERE puzzle_id = ? AND user_id = ? AND kind = 'answer' ORDER BY attempt_at DESC",
    )
      .bind(puzzleId, player.id)
      .all<{ is_correct: number }>()

    let consecutive = 0
    for (const h of history.results || []) {
      if (h.is_correct === 1) consecutive++
      else break
    }

    const nextLevel = isCorrect ? consecutive : 0
    nextReviewAt = calculateNextReview(isCorrect, nextLevel, now)
    repetitions = nextLevel
  }

  const attemptId = crypto.randomUUID()
  await c.env.DB.prepare(`
    INSERT INTO puzzle_attempt (
      id, puzzle_id, user_id, answer, is_correct, kind, next_review_at, attempt_at,
      algorithm, ease_factor, repetitions, interval_days
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
    .bind(
      attemptId,
      puzzleId,
      player.id,
      answer,
      isCorrect ? 1 : 0,
      kind,
      nextReviewAt,
      now,
      algorithm,
      easeFactor,
      repetitions,
      intervalDays,
    )
    .run()

  // correct_move is returned only AFTER the attempt is recorded (D-01 leak fix).
  return c.json({
    correct: isCorrect,
    completed: true,
    correct_move: expectedMove,
    next_review_at: nextReviewAt,
    algorithm,
    kind,
    ease_factor: easeFactor,
    repetitions,
    interval_days: intervalDays,
  })
})

// GET /api/puzzles/due
puzzlesRouter.get('/api/puzzles/due', async (c) => {
  const player = c.get('player')
  const requestedPlayer = c.req.query('player_id')
  if (requestedPlayer !== undefined && requestedPlayer !== player.id) {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_puzzle_queue_access')
    return c.json({ error: 'Доступ заборонено.', field: 'player_id', reason: 'access_denied' }, 403)
  }
  const now = Date.now()
  const url = new URL(c.req.url)
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 200)
  const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0)
  const originFilter = url.searchParams.get('origin')
  const themeFilter = url.searchParams.get('theme')?.trim() || null

  // Personal ranking from the content-based recommender instead of the due order.
  if (url.searchParams.get('for_you') === '1') {
    const ranked = await rankPuzzlesForPlayer(c.env.DB, player.id, limit)
    return c.json({ items: ranked.map(toPuzzleView), total: ranked.length, limit, offset: 0 })
  }

  const ownerClause =
    originFilter === 'book'
      ? `p.origin = 'book' AND p.owner_id = ?`
      : originFilter === 'analysis'
        ? `p.origin = 'analysis' AND g.owner_id = ?`
        : `((p.origin = 'analysis' AND g.owner_id = ?) OR (p.origin = 'book' AND p.owner_id = ?))`
  const ownerBinds =
    originFilter === 'book' || originFilter === 'analysis' ? [player.id] : [player.id, player.id]
  const themeClause = themeFilter ? ' AND p.theme = ?' : ''
  const themeBinds = themeFilter ? [themeFilter] : []

  // Count total due puzzles for pagination metadata.
  const totalRow = await c.env.DB.prepare(`
    SELECT COUNT(*) AS total FROM (
      SELECT p.id
      FROM puzzle p
      LEFT JOIN move_classification mc ON mc.id = p.classification_id
      LEFT JOIN game_move gm ON gm.id = mc.game_move_id
      LEFT JOIN game g ON g.id = gm.game_id
      LEFT JOIN puzzle_attempt pa ON pa.puzzle_id = p.id AND pa.user_id = ?
      WHERE ${ownerClause}${themeClause}
      GROUP BY p.id
      HAVING MAX(pa.next_review_at) IS NULL OR MAX(pa.next_review_at) <= ?
    )
  `).bind(player.id, ...ownerBinds, ...themeBinds, now).first<{ total: number }>()
  const total = totalRow?.total ?? 0

  const { results } = await c.env.DB.prepare(`
    SELECT
      p.id,
      p.fen,
      p.difficulty,
      p.origin,
      p.title,
      p.theme,
      gm.game_id,
      gm.half_move,
      COALESCE(mc.category, 'book') AS category,
      COUNT(CASE WHEN pa.kind = 'answer' THEN 1 END) AS attempts,
      MAX(CASE WHEN pa.is_correct = 1 THEN 1 ELSE 0 END) AS solved,
      MAX(pa.next_review_at) AS next_review_at
    FROM puzzle p
    LEFT JOIN move_classification mc ON mc.id = p.classification_id
    LEFT JOIN game_move gm ON gm.id = mc.game_move_id
    LEFT JOIN game g ON g.id = gm.game_id
    LEFT JOIN puzzle_attempt pa ON pa.puzzle_id = p.id AND pa.user_id = ?
    WHERE ${ownerClause}${themeClause}
    GROUP BY p.id
    HAVING MAX(pa.next_review_at) IS NULL OR MAX(pa.next_review_at) <= ?
    ORDER BY p.difficulty ASC, p.created_at DESC
    LIMIT ? OFFSET ?
  `)
    .bind(player.id, ...ownerBinds, ...themeBinds, now, limit, offset)
    .all<{
      id: string
      fen: string
      difficulty: number
      origin: string
      title: string | null
      theme: string | null
      game_id: string | null
      half_move: number | null
      category: MoveCategory | null
      attempts: number
      solved: number
      next_review_at: number | null
    }>()

  // correct_move is intentionally omitted (D-01 leak fix).
  return c.json({ items: (results || []).map(toPuzzleView), total, limit, offset })
})

// GET /api/puzzles/schedule
puzzlesRouter.get('/api/puzzles/schedule', async (c) => {
  const player = c.get('player')
  const now = Date.now()

  // Scope to puzzles in games the player owns, book puzzles they imported,
  // or students they can access as trainer/admin (D-01).
  const { results } = await c.env.DB.prepare(`
    SELECT
      p.id,
      p.difficulty,
      COALESCE(mc.category, 'book') AS category,
      MAX(pa.next_review_at) AS next_review_at,
      MAX(CASE WHEN pa.is_correct = 1 THEN 1 ELSE 0 END) AS is_correct
    FROM puzzle_attempt pa
    JOIN puzzle p ON p.id = pa.puzzle_id
    LEFT JOIN move_classification mc ON mc.id = p.classification_id
    LEFT JOIN game_move gm ON gm.id = mc.game_move_id
    LEFT JOIN game g ON g.id = gm.game_id
    WHERE pa.user_id = ? AND pa.next_review_at IS NOT NULL
      AND (
        COALESCE(g.owner_id, p.owner_id) = ?
        OR EXISTS (
          SELECT 1 FROM trainer_student ts
          WHERE ts.student_id = COALESCE(g.owner_id, p.owner_id)
            AND ts.trainer_id = ?
            AND ts.status = 'active'
            AND ts.assigned_at <= ? AND ts.expires_at > ?
        )
        OR ? = 'admin'
      )
    GROUP BY p.id
    ORDER BY next_review_at ASC
  `)
    .bind(player.id, player.id, player.id, now, now, player.role)
    .all<{
      id: string
      difficulty: number
      category: string
      next_review_at: number
      is_correct: number
    }>()

  const buckets = {
    overdue: [] as { id: string; difficulty: number; category: string; next_review_at: number; is_correct: number }[],
    today: [] as { id: string; difficulty: number; category: string; next_review_at: number; is_correct: number }[],
    tomorrow: [] as { id: string; difficulty: number; category: string; next_review_at: number; is_correct: number }[],
    this_week: [] as { id: string; difficulty: number; category: string; next_review_at: number; is_correct: number }[],
    later: [] as { id: string; difficulty: number; category: string; next_review_at: number; is_correct: number }[],
  }

  for (const r of results || []) {
    const bucket = categorizeScheduleBucket(r.next_review_at, now)
    buckets[bucket].push(r)
  }

  return c.json({
    total: results?.length || 0,
    buckets,
  })
})
