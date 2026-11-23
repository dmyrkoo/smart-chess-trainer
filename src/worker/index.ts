import { Hono, type Context as HonoContext } from 'hono'
import {
  createFreebuffAuth,
  isSameOriginRequest,
  type FreebuffAuth,
} from '@freebuff/auth'
import { getCookie, setCookie } from 'hono/cookie'
import { bodyLimit } from 'hono/body-limit'
import { Chess } from 'chess.js'
import { evaluatePosition } from '../shared/eval-adapter'
import { classifyMove } from '../shared/classifier'
import { generatePuzzleCandidate } from '../shared/puzzle-generator'
import { calculateNextReview, categorizeScheduleBucket } from '../shared/repetition'
import type {
  UserRole,
  OwnerColor,
  GameStatus,
  MoveCategory,
  Session,
  GameSummary,
  GameAnalysisStatus,
  PuzzleView,
  StudentProgress,
} from '../shared/sct-types'

// ── Environment ──────────────────────────────────────────────────

type Env = {
  ASSETS: Fetcher
  DB: D1Database
  REALTIME?: DurableObjectNamespace
  FREEBUFF_CLIENT_ID?: string
  FREEBUFF_ISSUER?: string
  APP_ORIGIN: string
}
type Player = { id: string; name: string; role: UserRole; sub: string | null }
type Context = { Bindings: Env; Variables: { player: Player } }

// ── Freebuff auth cache ─────────────────────────────────────────

let cached: { key: string; auth: FreebuffAuth } | undefined
function authFor(env: Env) {
  if (!env.FREEBUFF_CLIENT_ID) return null
  const key = `${env.FREEBUFF_CLIENT_ID}|${env.FREEBUFF_ISSUER}|${env.APP_ORIGIN}`
  if (cached?.key !== key)
    cached = {
      key,
      auth: createFreebuffAuth({
        clientId: env.FREEBUFF_CLIENT_ID,
        issuer: env.FREEBUFF_ISSUER,
        baseUrl: env.APP_ORIGIN,
        allowInsecureLocalhost: env.APP_ORIGIN.startsWith('http://127.0.0.1:'),
      }),
    }
  return cached.auth
}

// ── D1 schema initialisation (8 SCT tables) ─────────────────────

const initialized = new WeakMap<D1Database, Promise<unknown>>()
function initialize(db: D1Database) {
  let pending = initialized.get(db)
  if (!pending) {
    pending = db
      .batch([
        // 1. users
        db.prepare(`CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player','trainer','admin')),
          token_hash TEXT UNIQUE NOT NULL,
          sub TEXT,
          expires_at INTEGER NOT NULL,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
        // 2. trainer_student (UC-07, FR-14)
        db.prepare(`CREATE TABLE IF NOT EXISTS trainer_student (
          trainer_id TEXT NOT NULL REFERENCES users(id),
          student_id TEXT NOT NULL REFERENCES users(id),
          assigned_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL,
          PRIMARY KEY (trainer_id, student_id, assigned_at)
        )`),
        // 3. game (UC-01, FR-01/08)
        db.prepare(`CREATE TABLE IF NOT EXISTS game (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL REFERENCES users(id),
          pgn TEXT NOT NULL,
          owner_color TEXT NOT NULL CHECK(owner_color IN ('w','b')),
          status TEXT NOT NULL DEFAULT 'importing' CHECK(status IN ('importing','analyzing','complete','failed')),
          move_count INTEGER NOT NULL DEFAULT 0,
          pgn_hash TEXT NOT NULL,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
          UNIQUE(owner_id, pgn_hash)
        )`),
        // 4. position_eval (UC-03, FR-05/06) — fen_norm AK, zobrist index
        db.prepare(`CREATE TABLE IF NOT EXISTS position_eval (
          position_id TEXT PRIMARY KEY,
          fen_norm TEXT UNIQUE NOT NULL,
          zobrist_hash INTEGER NOT NULL DEFAULT 0,
          eval_cp INTEGER,
          best_move TEXT,
          depth INTEGER,
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','evaluated','failed')),
          evaluated_at INTEGER
        )`),
        // 5. game_move (UC-01, FR-04)
        db.prepare(`CREATE TABLE IF NOT EXISTS game_move (
          id TEXT PRIMARY KEY,
          game_id TEXT NOT NULL REFERENCES game(id) ON DELETE CASCADE,
          half_move INTEGER NOT NULL,
          san TEXT NOT NULL,
          uci TEXT NOT NULL,
          position_before_id TEXT NOT NULL REFERENCES position_eval(position_id),
          position_after_id TEXT NOT NULL REFERENCES position_eval(position_id),
          created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
        // 6. move_classification (UC-03, FR-09)
        db.prepare(`CREATE TABLE IF NOT EXISTS move_classification (
          id TEXT PRIMARY KEY,
          game_move_id TEXT NOT NULL UNIQUE REFERENCES game_move(id) ON DELETE CASCADE,
          category TEXT NOT NULL CHECK(category IN ('blunder','mistake','inaccuracy','good','excellent','book')),
          eval_loss INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
        // 7. puzzle (UC-04, FR-09)
        db.prepare(`CREATE TABLE IF NOT EXISTS puzzle (
          id TEXT PRIMARY KEY,
          classification_id TEXT NOT NULL UNIQUE REFERENCES move_classification(id),
          fen TEXT NOT NULL,
          correct_move TEXT NOT NULL,
          difficulty INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
        // 8. puzzle_attempt (UC-05, FR-11/12)
        db.prepare(`CREATE TABLE IF NOT EXISTS puzzle_attempt (
          id TEXT PRIMARY KEY,
          puzzle_id TEXT NOT NULL REFERENCES puzzle(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id),
          answer TEXT NOT NULL,
          is_correct INTEGER NOT NULL DEFAULT 0,
          next_review_at INTEGER,
          attempt_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
        // Indexes
        db.prepare('CREATE INDEX IF NOT EXISTS idx_position_zobrist ON position_eval(zobrist_hash)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_game_owner ON game(owner_id, created_at)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_game_move_game ON game_move(game_id, half_move)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_classification ON puzzle(classification_id)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_attempt_user ON puzzle_attempt(user_id, next_review_at)'),
        // Access denial log (UC-08, FR-15)
        db.prepare(`CREATE TABLE IF NOT EXISTS access_denial_log (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          resource TEXT NOT NULL,
          reason TEXT NOT NULL,
          attempted_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
      ])
      .catch((error) => {
        initialized.delete(db)
        throw error
      })
    initialized.set(db, pending)
  }
  return pending
}

// ── Helpers ──────────────────────────────────────────────────────

async function hash(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('')
}

function logDenial(db: D1Database, userId: string | null, resource: string, reason: string) {
  db.prepare(
    'INSERT INTO access_denial_log (id, user_id, resource, reason, attempted_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), userId, resource, reason, Date.now())
    .run()
    .catch(() => {})
}

async function canAccessStudent(
  db: D1Database,
  actor: Player,
  studentId: string,
): Promise<boolean> {
  if (actor.id === studentId || actor.role === 'admin') return true
  if (actor.role !== 'trainer') return false
  const now = Date.now()
  const link = await db.prepare(
    'SELECT 1 FROM trainer_student WHERE trainer_id = ? AND student_id = ? AND assigned_at <= ? AND expires_at > ?',
  )
    .bind(actor.id, studentId, now, now)
    .first()
  return !!link
}

async function canAccessGame(
  db: D1Database,
  actor: Player,
  gameOwnerId: string,
): Promise<boolean> {
  if (actor.id === gameOwnerId || actor.role === 'admin') return true
  return canAccessStudent(db, actor, gameOwnerId)
}

function normalizeFen(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

function zobristHash(fenNorm: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < fenNorm.length; i++) {
    h ^= fenNorm.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h | 0
}

async function batchAll(db: D1Database, stmts: D1PreparedStatement[]): Promise<void> {
  const chunkSize = 100
  for (let i = 0; i < stmts.length; i += chunkSize) {
    await db.batch(stmts.slice(i, i + chunkSize))
  }
}

async function analyzeGame(db: D1Database, gameId: string): Promise<boolean> {
  try {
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

    if (!moves || moves.length === 0) return false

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
    const updateStmts: D1PreparedStatement[] = []
    const now = Date.now()

    for (const p of positions || []) {
      if (p.status === 'evaluated' && p.eval_cp !== null) {
        posMap.set(p.position_id, { eval_cp: p.eval_cp, best_move: p.best_move })
      } else {
        const evalRes = evaluatePosition(p.fen_norm)
        posMap.set(p.position_id, { eval_cp: evalRes.score_cp, best_move: evalRes.best_move })
        updateStmts.push(
          db.prepare(
            'UPDATE position_eval SET eval_cp = ?, best_move = ?, depth = ?, status = ?, evaluated_at = ? WHERE position_id = ?',
          ).bind(evalRes.score_cp, evalRes.best_move, evalRes.depth, 'evaluated', now, p.position_id),
        )
      }
    }

    if (updateStmts.length > 0) {
      await batchAll(db, updateStmts)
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

    await db.prepare('UPDATE game SET status = ? WHERE id = ?').bind('complete', gameId).run()
    return true
  } catch (err) {
    console.error('Analysis error for game', gameId, err)
    await db.prepare('UPDATE game SET status = ? WHERE id = ?').bind('failed', gameId).run().catch(() => {})
    return false
  }
}

async function generatePuzzlesForGame(db: D1Database, gameId: string): Promise<number> {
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

// ── Hono app ─────────────────────────────────────────────────────

const app = new Hono<Context>()

// Body limit
app.use(
  '/api/*',
  bodyLimit({
    maxSize: 10 * 1024 * 1024, // 10 MB for PGN import (FR-01)
    onError: (c) => c.json({ error: 'Запит занадто великий.' }, 413),
  }),
)

// Auth middleware — creates or finds user, sets player variable
app.use('/api/*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  if (!c.env.DB || !c.env.APP_ORIGIN)
    return c.json({ error: 'Базу даних не підключено.' }, 503)
  if (c.req.method !== 'GET') {
    const origin = c.req.header('origin')
    const allowed =
      isSameOriginRequest(c.req.raw, c.env.APP_ORIGIN) ||
      (origin &&
        (origin === c.env.APP_ORIGIN ||
          origin === 'http://localhost:5184' ||
          origin === 'http://127.0.0.1:5184' ||
          origin === 'http://localhost:5173' ||
          origin === 'http://127.0.0.1:5173'))
    if (!allowed) {
      return c.json({ error: 'Міжсайтовий запит відхилено.' }, 403)
    }
  }
  if (
    c.req.method !== 'GET' &&
    c.req.path !== '/api/session' &&
    !c.req.header('content-type')?.startsWith('application/json')
  )
    return c.json({ error: 'Відправте JSON.' }, 415)
  await initialize(c.env.DB)
  const token = getCookie(
    c,
    c.env.APP_ORIGIN.startsWith('https:') ? '__Host-sct' : 'sct-local',
  )
  const stored =
    token && /^[a-f0-9]{64}$/.test(token)
      ? await c.env.DB.prepare(
          'SELECT id, name, role FROM users WHERE token_hash = ? AND expires_at > ?',
        )
          .bind(await hash(token), Date.now())
          .first<{ id: string; name: string; role: UserRole }>()
      : null
  const user = await authFor(c.env)?.getUser(c.req.raw)
  if (stored)
    c.set('player', {
      ...stored,
      name: user?.name?.slice(0, 40) || stored.name,
      sub: user?.sub ?? null,
    })
  else if (c.req.path !== '/api/session')
    return c.json({ error: 'Оновіть сторінку, щоб увійти як гість.' }, 401)
  await next()
})

// ── POST /api/session ───────────────────────────────────────────

app.post('/api/session', async (c) => {
  let player = c.get('player')
  const user = await authFor(c.env)?.getUser(c.req.raw)
  if (!player) {
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
    player = {
      id: crypto.randomUUID(),
      name:
        user?.name?.slice(0, 40) ||
        `Гість ${Math.floor(1000 + Math.random() * 9000)}`,
      role: 'player' as UserRole,
      sub: user?.sub ?? null,
    }
    await c.env.DB.prepare(
      'INSERT INTO users (id, token_hash, name, role, sub, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        player.id,
        await hash(token),
        player.name,
        player.role,
        player.sub,
        Date.now() + 30 * 86400000,
        Date.now(),
      )
      .run()
    const secure = c.env.APP_ORIGIN.startsWith('https:')
    setCookie(c, secure ? '__Host-sct' : 'sct-local', token, {
      httpOnly: true,
      secure,
      sameSite: 'Lax',
      path: '/',
      maxAge: 30 * 86400,
    })
  }
  const session: Session = {
    id: player.id,
    name: player.name,
    role: player.role,
    signedIn: !!user,
    authEnabled: !!c.env.FREEBUFF_CLIENT_ID,
  }
  return c.json(session)
})

// ── Placeholder routes (filled in later phases) ─────────────────

// Phase 2: PGN import (UC-01, FR-01/03/04/08/10)
app.post('/api/games/import', async (c) => {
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

  if (pgn.length > 10 * 1024 * 1024) {
    return c.json({ error: 'Розмір PGN перевищує ліміт 10 МБ.', field: 'pgn', reason: 'max_size_exceeded' }, 413)
  }

  const ownerColor: OwnerColor = body.color === 'b' ? 'b' : 'w'

  const chess = new Chess()
  try {
    chess.loadPgn(pgn)
  } catch (err) {
    return c.json(
      {
        error: 'Невалідний формат PGN.',
        field: 'pgn',
        reason: (err as Error).message || 'parse_error',
      },
      400,
    )
  }

  const moves = chess.history({ verbose: true })
  if (moves.length === 0) {
    return c.json(
      {
        error: 'PGN не містить валідних ходів.',
        field: 'pgn',
        reason: 'no_moves_found',
      },
      400,
    )
  }

  const pgnHash = await hash(pgn)
  const existing = await c.env.DB.prepare(
    'SELECT id FROM game WHERE owner_id = ? AND pgn_hash = ?',
  )
    .bind(player.id, pgnHash)
    .first<{ id: string }>()

  if (existing) {
    return c.json(
      {
        error: 'Цю партію вже було імпортовано раніше.',
        field: 'pgn',
        reason: 'duplicate_pgn',
        game_id: existing.id,
      },
      409,
    )
  }

  const gameId = crypto.randomUUID()
  const now = Date.now()
  const statements: D1PreparedStatement[] = []

  statements.push(
    c.env.DB.prepare(
      'INSERT INTO game (id, owner_id, pgn, owner_color, status, move_count, pgn_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(gameId, player.id, pgn, ownerColor, 'analyzing', moves.length, pgnHash, now),
  )

  const replay = new Chess()
  const posStatements: D1PreparedStatement[] = []
  const moveStatements: D1PreparedStatement[] = []

  const initialFenNorm = normalizeFen(replay.fen())
  const initialPosId = 'pos_' + (await hash(initialFenNorm)).slice(0, 32)
  posStatements.push(
    c.env.DB.prepare(
      'INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, status) VALUES (?, ?, ?, ?) ON CONFLICT(fen_norm) DO NOTHING',
    ).bind(initialPosId, initialFenNorm, zobristHash(initialFenNorm), 'pending'),
  )

  let prevPosId = initialPosId

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i]
    replay.move({ from: m.from, to: m.to, promotion: m.promotion })
    const fenAfter = replay.fen()
    const fenAfterNorm = normalizeFen(fenAfter)
    const afterPosId = 'pos_' + (await hash(fenAfterNorm)).slice(0, 32)

    posStatements.push(
      c.env.DB.prepare(
        'INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, status) VALUES (?, ?, ?, ?) ON CONFLICT(fen_norm) DO NOTHING',
      ).bind(afterPosId, fenAfterNorm, zobristHash(fenAfterNorm), 'pending'),
    )

    const moveId = crypto.randomUUID()
    const uci = `${m.from}${m.to}${m.promotion || ''}`
    moveStatements.push(
      c.env.DB.prepare(
        'INSERT INTO game_move (id, game_id, half_move, san, uci, position_before_id, position_after_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(moveId, gameId, i + 1, m.san, uci, prevPosId, afterPosId, now),
    )

    prevPosId = afterPosId
  }

  await batchAll(c.env.DB, [...statements, ...posStatements, ...moveStatements])

  // Automatically evaluate positions and classify moves (UC-03)
  await analyzeGame(c.env.DB, gameId)

  const finalSummary = await c.env.DB.prepare(`
    SELECT
      g.id,
      g.pgn,
      g.owner_color,
      g.status,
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
    .bind(gameId, player.id)
    .first<GameSummary>()

  return c.json(
    finalSummary || {
      id: gameId,
      pgn,
      owner_color: ownerColor,
      status: 'analyzing',
      move_count: moves.length,
      created_at: now,
      blunders: 0,
      mistakes: 0,
      inaccuracies: 0,
      puzzle_count: 0,
    },
    201,
  )
})

app.get('/api/games', async (c) => {
  const player = c.get('player')
  const { results } = await c.env.DB.prepare(`
    SELECT
      g.id,
      g.pgn,
      g.owner_color,
      g.status,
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
  `)
    .bind(player.id)
    .all<GameSummary>()

  return c.json(results || [])
})

app.get('/api/games/:id', async (c) => {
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
    return c.json({ error: 'Доступ заборонено.', field: 'id', reason: 'access_denied' }, 403)
  }

  const summary = await c.env.DB.prepare(`
    SELECT
      g.id,
      g.pgn,
      g.owner_color,
      g.status,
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

app.get('/api/games/:id/moves', async (c) => {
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
    return c.json({ error: 'Доступ заборонено.', field: 'id', reason: 'access_denied' }, 403)
  }

  const { results } = await c.env.DB.prepare(`
    SELECT
      gm.id,
      gm.half_move,
      gm.san,
      gm.uci,
      mc.category,
      mc.eval_loss
    FROM game_move gm
    LEFT JOIN move_classification mc ON mc.game_move_id = gm.id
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
    }>()

  return c.json(results || [])
})

app.get('/api/games/:id/status', async (c) => {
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
    return c.json({ error: 'Доступ заборонено.', field: 'id', reason: 'access_denied' }, 403)
  }

  const counts = await c.env.DB.prepare(`
    SELECT
      COUNT(DISTINCT pe.position_id) AS positions_total,
      COUNT(DISTINCT CASE WHEN pe.status = 'evaluated' THEN pe.position_id END) AS positions_evaluated,
      COUNT(DISTINCT CASE WHEN pe.status != 'evaluated' THEN pe.position_id END) AS positions_unevaluated
    FROM game_move gm
    JOIN position_eval pe ON pe.position_id = gm.position_after_id
    WHERE gm.game_id = ?
  `)
    .bind(id)
    .first<{
      positions_total: number
      positions_evaluated: number
      positions_unevaluated: number
    }>()

  const statusPayload: GameAnalysisStatus = {
    game_id: game.id,
    status: game.status,
    move_count: game.move_count,
    positions_total: counts?.positions_total ?? 0,
    positions_evaluated: counts?.positions_evaluated ?? 0,
    positions_unevaluated: counts?.positions_unevaluated ?? 0,
  }
  return c.json(statusPayload)
})

// Phase 3: Analysis (UC-03, FR-05/06/07/09)
app.post('/api/games/:id/analyze', async (c) => {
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

  await c.env.DB.prepare('UPDATE game SET status = ? WHERE id = ?').bind('analyzing', id).run()
  const ok = await analyzeGame(c.env.DB, id)
  if (!ok) {
    return c.json({ error: 'Помилка аналізу партії.', field: 'game', reason: 'analysis_failed' }, 500)
  }

  const finalSummary = await c.env.DB.prepare(`
    SELECT
      g.id,
      g.pgn,
      g.owner_color,
      g.status,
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

// Phase 4: FEN analysis (UC-02, FR-02)
app.post('/api/positions/analyze', async (c) => {
  let body: { fen?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Невалідний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }

  const rawFen = body.fen?.trim()
  if (!rawFen) {
    return c.json({ error: 'FEN рядок не може бути порожнім.', field: 'fen', reason: 'empty_fen' }, 400)
  }

  if (rawFen.length > 255) {
    return c.json({ error: 'Довжина FEN не повинна перевищувати 255 символів.', field: 'fen', reason: 'max_length_exceeded' }, 400)
  }

  try {
    new Chess(rawFen)
  } catch (err) {
    return c.json({
      error: 'Невалідний FEN запис.',
      field: 'fen',
      reason: (err as Error).message || 'invalid_fen',
    }, 400)
  }

  const fenNorm = normalizeFen(rawFen)

  const cached = await c.env.DB.prepare(
    'SELECT eval_cp, best_move, depth, status FROM position_eval WHERE fen_norm = ?',
  )
    .bind(fenNorm)
    .first<{
      eval_cp: number | null
      best_move: string | null
      depth: number | null
      status: string
    }>()

  if (cached && cached.status === 'evaluated' && cached.eval_cp !== null) {
    return c.json({
      fen: rawFen,
      score_cp: cached.eval_cp,
      best_move: cached.best_move,
      depth: cached.depth || 1,
      cached: true,
    })
  }

  const evalRes = evaluatePosition(rawFen)
  const posId = 'pos_' + (await hash(fenNorm)).slice(0, 32)
  const now = Date.now()

  await c.env.DB.prepare(`
    INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, eval_cp, best_move, depth, status, evaluated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'evaluated', ?)
    ON CONFLICT(fen_norm) DO UPDATE SET
      eval_cp = excluded.eval_cp,
      best_move = excluded.best_move,
      depth = excluded.depth,
      status = 'evaluated',
      evaluated_at = excluded.evaluated_at
  `)
    .bind(posId, fenNorm, zobristHash(fenNorm), evalRes.score_cp, evalRes.best_move, evalRes.depth, now)
    .run()

  return c.json({
    fen: rawFen,
    score_cp: evalRes.score_cp,
    best_move: evalRes.best_move,
    depth: evalRes.depth,
    cached: false,
  })
})

// Phase 5: Puzzle generation (UC-04, FR-09)
app.get('/api/games/:id/puzzles', async (c) => {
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
      p.correct_move,
      p.difficulty,
      gm.game_id,
      gm.half_move,
      mc.category,
      COUNT(pa.id) AS attempts,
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
      correct_move: string
      difficulty: number
      game_id: string
      half_move: number
      category: MoveCategory
      attempts: number
      solved: number
      next_review_at: number | null
    }>()

  const views: PuzzleView[] = (results || []).map((r) => ({
    id: r.id,
    fen: r.fen,
    correct_move: r.correct_move,
    difficulty: r.difficulty,
    solved: Boolean(r.solved),
    attempts: r.attempts,
    next_review_at: r.next_review_at,
    game_id: r.game_id,
    half_move: r.half_move,
    category: r.category,
  }))

  return c.json(views)
})

// Phase 6: Puzzle solving and spaced repetition (UC-05/06, FR-10/11/12/13)
app.post('/api/puzzles/:id/attempt', async (c) => {
  const player = c.get('player')
  const puzzleId = c.req.param('id')
  let body: { answer?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Невалідний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }

  const answer = body.answer?.trim()
  if (!answer) {
    return c.json({ error: 'Відповідь не може бути порожньою.', field: 'answer', reason: 'empty_answer' }, 400)
  }

  const puzzle = await c.env.DB.prepare(
    'SELECT id, correct_move FROM puzzle WHERE id = ?',
  )
    .bind(puzzleId)
    .first<{ id: string; correct_move: string }>()

  if (!puzzle) {
    return c.json({ error: 'Вправу не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  const isCorrect = answer.toLowerCase() === puzzle.correct_move.toLowerCase()
  const now = Date.now()

  const history = await c.env.DB.prepare(
    'SELECT is_correct FROM puzzle_attempt WHERE puzzle_id = ? AND user_id = ? ORDER BY attempt_at DESC',
  )
    .bind(puzzleId, player.id)
    .all<{ is_correct: number }>()

  let consecutive = 0
  for (const h of history.results || []) {
    if (h.is_correct === 1) consecutive++
    else break
  }

  const nextLevel = isCorrect ? consecutive : 0
  const nextReviewAt = calculateNextReview(isCorrect, nextLevel, now)

  const attemptId = crypto.randomUUID()
  await c.env.DB.prepare(`
    INSERT INTO puzzle_attempt (id, puzzle_id, user_id, answer, is_correct, next_review_at, attempt_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
    .bind(attemptId, puzzleId, player.id, answer, isCorrect ? 1 : 0, nextReviewAt, now)
    .run()

  return c.json({
    correct: isCorrect,
    correct_move: puzzle.correct_move,
    next_review_at: nextReviewAt,
  })
})

app.get('/api/puzzles/due', async (c) => {
  const player = c.get('player')
  const now = Date.now()

  const { results } = await c.env.DB.prepare(`
    SELECT
      p.id,
      p.fen,
      p.correct_move,
      p.difficulty,
      gm.game_id,
      gm.half_move,
      mc.category,
      COUNT(pa.id) AS attempts,
      MAX(CASE WHEN pa.is_correct = 1 THEN 1 ELSE 0 END) AS solved,
      MAX(pa.next_review_at) AS next_review_at
    FROM puzzle p
    JOIN move_classification mc ON mc.id = p.classification_id
    JOIN game_move gm ON gm.id = mc.game_move_id
    JOIN game g ON g.id = gm.game_id
    LEFT JOIN puzzle_attempt pa ON pa.puzzle_id = p.id AND pa.user_id = ?
    WHERE g.owner_id = ? AND (pa.id IS NULL OR pa.next_review_at <= ?)
    GROUP BY p.id
    ORDER BY p.difficulty ASC, p.created_at DESC
  `)
    .bind(player.id, player.id, now)
    .all<{
      id: string
      fen: string
      correct_move: string
      difficulty: number
      game_id: string
      half_move: number
      category: MoveCategory
      attempts: number
      solved: number
      next_review_at: number | null
    }>()

  const views: PuzzleView[] = (results || []).map((r) => ({
    id: r.id,
    fen: r.fen,
    correct_move: r.correct_move,
    difficulty: r.difficulty,
    solved: Boolean(r.solved),
    attempts: r.attempts,
    next_review_at: r.next_review_at,
    game_id: r.game_id,
    half_move: r.half_move,
    category: r.category,
  }))

  return c.json(views)
})

app.get('/api/puzzles/schedule', async (c) => {
  const player = c.get('player')
  const now = Date.now()

  const { results } = await c.env.DB.prepare(`
    SELECT
      p.id,
      p.difficulty,
      mc.category,
      MAX(pa.next_review_at) AS next_review_at,
      MAX(CASE WHEN pa.is_correct = 1 THEN 1 ELSE 0 END) AS is_correct
    FROM puzzle_attempt pa
    JOIN puzzle p ON p.id = pa.puzzle_id
    JOIN move_classification mc ON mc.id = p.classification_id
    WHERE pa.user_id = ? AND pa.next_review_at IS NOT NULL
    GROUP BY p.id
    ORDER BY next_review_at ASC
  `)
    .bind(player.id)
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

// Phase 7: Trainer progress and access control (UC-07/08, FR-14/15)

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
    return c.json({ error: 'Невалідний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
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
  const expiresAt = body.expires_at && body.expires_at > now ? body.expires_at : now + 90 * 86_400_000

  await c.env.DB.prepare(`
    INSERT INTO trainer_student (trainer_id, student_id, assigned_at, expires_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(trainer_id, student_id, assigned_at) DO UPDATE SET expires_at = excluded.expires_at
  `).bind(player.id, studentId, now, expiresAt).run()

  return c.json({
    trainer_id: player.id,
    student_id: studentId,
    student_name: student.name,
    assigned_at: now,
    expires_at: expiresAt,
  }, 201)
}

app.post('/api/trainer/link', handleTrainerLink)
app.post('/api/trainer/students', handleTrainerLink)

app.get('/api/trainer/students', async (c) => {
  const player = c.get('player')
  if (player.role !== 'trainer' && player.role !== 'admin') {
    logDenial(c.env.DB, player.id, c.req.path, 'trainer_role_required')
    return c.json({ error: 'Доступ заборонено: потрібна роль тренера.', reason: 'trainer_role_required' }, 403)
  }

  const now = Date.now()
  const { results } = await c.env.DB.prepare(`
    SELECT
      ts.student_id,
      u.name AS student_name,
      ts.assigned_at,
      ts.expires_at
    FROM trainer_student ts
    JOIN users u ON u.id = ts.student_id
    WHERE ts.trainer_id = ? AND ts.expires_at > ?
    ORDER BY ts.assigned_at DESC
  `).bind(player.id, now).all<{
    student_id: string
    student_name: string
    assigned_at: number
    expires_at: number
  }>()

  return c.json(results || [])
})

app.delete('/api/trainer/students/:student_id', async (c) => {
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

  return c.json({ success: true, message: "Зв'язок завершено." })
})

app.get('/api/trainer/students/:id/progress', async (c) => {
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

  const gamesCountRes = await c.env.DB.prepare(
    'SELECT COUNT(id) AS count FROM game WHERE owner_id = ?',
  ).bind(studentId).first<{ count: number }>()
  const gamesCount = gamesCountRes?.count ?? 0

  const movesRes = await c.env.DB.prepare(`
    SELECT
      COUNT(mc.id) AS total_classified,
      COUNT(CASE WHEN mc.category IN ('good', 'excellent', 'book') THEN 1 END) AS accurate_moves
    FROM game g
    JOIN game_move gm ON gm.game_id = g.id
    JOIN move_classification mc ON mc.game_move_id = gm.id
    WHERE g.owner_id = ?
  `).bind(studentId).first<{ total_classified: number; accurate_moves: number }>()

  const totalClassified = movesRes?.total_classified ?? 0
  const accurateMoves = movesRes?.accurate_moves ?? 0
  const accuracyPct = totalClassified > 0 ? Math.round((accurateMoves / totalClassified) * 100) : 0

  const puzzleRes = await c.env.DB.prepare(`
    SELECT
      COUNT(DISTINCT p.id) AS puzzles_total,
      COUNT(DISTINCT CASE WHEN pa.is_correct = 1 THEN p.id END) AS puzzles_solved,
      COUNT(pa.id) AS total_attempts
    FROM game g
    JOIN game_move gm ON gm.game_id = g.id
    JOIN move_classification mc ON mc.game_move_id = gm.id
    JOIN puzzle p ON p.classification_id = mc.id
    LEFT JOIN puzzle_attempt pa ON pa.puzzle_id = p.id AND pa.user_id = ?
    WHERE g.owner_id = ?
  `).bind(studentId, studentId).first<{
    puzzles_total: number
    puzzles_solved: number
    total_attempts: number
  }>()

  const puzzlesTotal = puzzleRes?.puzzles_total ?? 0
  const puzzlesSolved = puzzleRes?.puzzles_solved ?? 0
  const totalAttempts = puzzleRes?.total_attempts ?? 0
  const avgAttempts = puzzlesTotal > 0 ? Number((totalAttempts / puzzlesTotal).toFixed(1)) : 0

  const progress: StudentProgress = {
    student_id: studentId,
    student_name: student.name,
    games_count: gamesCount,
    accuracy_pct: accuracyPct,
    puzzles_total: puzzlesTotal,
    puzzles_solved: puzzlesSolved,
    avg_attempts: avgAttempts,
    improvement_trend: accuracyPct >= 50 ? 5 : 0,
  }

  return c.json(progress)
})

// ── Error handler ───────────────────────────────────────────────

app.onError((error, c) => {
  if (error instanceof SyntaxError)
    return c.json({ error: 'Невалідний запит.' }, 400)
  console.error('SCT request failed', error.name)
  return c.json({ error: 'Не вдалося виконати запит. Спробуйте ще раз.' }, 500)
})

app.notFound((c) =>
  c.req.path.startsWith('/auth/')
    ? c.json(
        {
          error: 'Вхід через Freebuff не увімкнено для цього середовища.',
        },
        503,
      )
    : c.req.path.startsWith('/api/')
      ? c.json({ error: 'Не знайдено.' }, 404)
      : c.env.ASSETS.fetch(c.req.raw),
)

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const handler = (req: Request) => Promise.resolve(app.fetch(req, env, ctx))
    return authFor(env)?.wrap(handler)(request) ?? handler(request)
  },
}

// Re-export app for later phases to extend
export { app, type Context, type Env, type Player, initialize, hash, logDenial }
