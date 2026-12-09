import { ANALYSIS_JOB_TABLE_SQL, MAX_ATTEMPTS } from '../queue/analysis-queue.ts'
import { zobrist64 } from '../../shared/zobrist.ts'
import { clocksFromGame, ecoFromPgn, timeControlBaseMs } from '../../shared/pgn-meta.ts'
import { errorThemes, mainTheme } from '../../shared/tactics.ts'
import { Chess } from 'chess.js'

const initialized = new WeakMap<D1Database, Promise<unknown>>()

const PUZZLE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS puzzle (
  id TEXT PRIMARY KEY,
  classification_id TEXT UNIQUE REFERENCES move_classification(id) ON DELETE CASCADE,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  origin TEXT NOT NULL DEFAULT 'analysis' CHECK(origin IN ('analysis','book')),
  source_pgn_hash TEXT,
  title TEXT,
  theme TEXT,
  solution_line TEXT,
  fen TEXT NOT NULL,
  correct_move TEXT NOT NULL,
  difficulty INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
)`

export const ASSIGNMENT_TABLE_SQL = `CREATE TABLE IF NOT EXISTS assignment (
  id TEXT PRIMARY KEY,
  trainer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT,
  target_count INTEGER NOT NULL CHECK(target_count BETWEEN 1 AND 50),
  note TEXT,
  due_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
)`

export const REPERTOIRE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS repertoire_move (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  color TEXT NOT NULL CHECK(color IN ('w','b')),
  zobrist64 TEXT NOT NULL,
  fen_norm TEXT NOT NULL,
  line TEXT NOT NULL DEFAULT '',
  uci TEXT NOT NULL,
  san TEXT NOT NULL,
  repetitions INTEGER NOT NULL DEFAULT 0,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  next_review_at INTEGER NOT NULL,
  last_correct INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  UNIQUE(owner_id, color, zobrist64)
)`

type TableColumn = { name: string }
type ForeignKey = { table: string; from: string; on_delete: string }

/**
 * Rebuild the puzzle table when an existing database still has the old shape:
 * a NOT NULL classification FK without ON DELETE CASCADE and no book columns.
 *
 * SQLite cannot alter constraints in place, so this is the standard 12-step
 * table rebuild. `defer_foreign_keys` lets us drop/rename while
 * `puzzle_attempt` references the table; the rename re-points child FKs.
 */
export async function migratePuzzleTable(db: D1Database): Promise<boolean> {
  const columns = await db
    .prepare('PRAGMA table_info(puzzle)')
    .all<TableColumn>()
  const foreignKeys = await db
    .prepare('PRAGMA foreign_key_list(puzzle)')
    .all<ForeignKey>()

  const hasOwner = (columns.results || []).some((c) => c.name === 'owner_id')
  const hasOrigin = (columns.results || []).some((c) => c.name === 'origin')
  const cascades = (foreignKeys.results || []).some(
    (fk) => fk.table === 'move_classification' && fk.on_delete === 'CASCADE',
  )

  if (hasOwner && hasOrigin && cascades) return false

  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys = ON'),
    // `DROP TABLE puzzle` fires ON DELETE CASCADE on puzzle_attempt, so keep a
    // FK-free copy of attempts and restore it after the rebuilt table is in place.
    db.prepare('DROP TABLE IF EXISTS puzzle_attempt_backup'),
    db.prepare('CREATE TABLE puzzle_attempt_backup AS SELECT * FROM puzzle_attempt'),
    db.prepare(`CREATE TABLE puzzle_new (
      id TEXT PRIMARY KEY,
      classification_id TEXT UNIQUE REFERENCES move_classification(id) ON DELETE CASCADE,
      owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      origin TEXT NOT NULL DEFAULT 'analysis' CHECK(origin IN ('analysis','book')),
      source_pgn_hash TEXT,
      title TEXT,
      theme TEXT,
      solution_line TEXT,
      fen TEXT NOT NULL,
      correct_move TEXT NOT NULL,
      difficulty INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    )`),
    db.prepare(`INSERT INTO puzzle_new (
      id, classification_id, owner_id, origin, source_pgn_hash, title, theme,
      solution_line, fen, correct_move, difficulty, created_at
    )
    SELECT
      p.id,
      p.classification_id,
      g.owner_id,
      'analysis',
      NULL, NULL, NULL, NULL,
      p.fen,
      p.correct_move,
      p.difficulty,
      p.created_at
    FROM puzzle p
    LEFT JOIN move_classification mc ON mc.id = p.classification_id
    LEFT JOIN game_move gm ON gm.id = mc.game_move_id
    LEFT JOIN game g ON g.id = gm.game_id`),
    db.prepare('DROP TABLE puzzle'),
    db.prepare('ALTER TABLE puzzle_new RENAME TO puzzle'),
    db.prepare('INSERT INTO puzzle_attempt SELECT * FROM puzzle_attempt_backup'),
    db.prepare('DROP TABLE puzzle_attempt_backup'),
  ])

  return true
}

/** Fills `zobrist64` for rows created before the column existed (one-time, in pages). */
export async function backfillZobrist64(db: D1Database, pageSize = 500): Promise<number> {
  let total = 0
  for (;;) {
    const { results } = await db
      .prepare('SELECT position_id, fen_norm FROM position_eval WHERE zobrist64 IS NULL LIMIT ?')
      .bind(pageSize)
      .all<{ position_id: string; fen_norm: string }>()
    if (!results?.length) return total
    const update = db.prepare('UPDATE position_eval SET zobrist64 = ? WHERE position_id = ?')
    await db.batch(results.map((r) => update.bind(zobrist64(r.fen_norm), r.position_id)))
    total += results.length
    if (results.length < pageSize) return total
  }
}

/**
 * Fills ECO, base time and move clocks for games imported before these
 * columns existed (one-time, a page of games at a time).
 */
export async function backfillPgnMeta(db: D1Database, pageSize = 50): Promise<number> {
  let total = 0
  for (;;) {
    const { results } = await db
      .prepare('SELECT id, pgn FROM game WHERE meta_parsed = 0 LIMIT ?')
      .bind(pageSize)
      .all<{ id: string; pgn: string }>()
    if (!results?.length) return total
    const stmts: D1PreparedStatement[] = []
    for (const g of results) {
      stmts.push(db.prepare('UPDATE game SET eco = ?, time_base_ms = ?, meta_parsed = 1 WHERE id = ?')
        .bind(ecoFromPgn(g.pgn), timeControlBaseMs(g.pgn), g.id))
      if (!g.pgn.includes('[%clk')) continue
      const chess = new Chess()
      try {
        chess.loadPgn(g.pgn)
      } catch {
        continue
      }
      const { results: moves } = await db
        .prepare('SELECT id FROM game_move WHERE game_id = ? ORDER BY half_move')
        .bind(g.id)
        .all<{ id: string }>()
      const clocks = clocksFromGame(chess)
      const update = db.prepare('UPDATE game_move SET clock_ms = ? WHERE id = ?')
      moves?.forEach((m, i) => {
        if (clocks[i] !== null && clocks[i] !== undefined) stmts.push(update.bind(clocks[i], m.id))
      })
    }
    for (let i = 0; i < stmts.length; i += 100) await db.batch(stmts.slice(i, i + 100))
    total += results.length
    if (results.length < pageSize) return total
  }
}

/**
 * Computes themes for errors classified before themes existed, and tags
 * analysis puzzles that have no theme yet (one-time, in pages).
 */
export async function backfillThemes(db: D1Database, pageSize = 200): Promise<number> {
  let total = 0
  for (;;) {
    const { results } = await db.prepare(`
      SELECT mc.id, mc.category, gm.uci, pb.fen_norm AS fen_before, pb.best_move AS best_before,
             pa.fen_norm AS fen_after, pa.best_move AS best_after
      FROM move_classification mc
      JOIN game_move gm ON gm.id = mc.game_move_id
      JOIN position_eval pb ON pb.position_id = gm.position_before_id
      JOIN position_eval pa ON pa.position_id = gm.position_after_id
      WHERE mc.category IN ('blunder', 'mistake', 'inaccuracy') AND mc.missed_theme IS NULL
      LIMIT ?`).bind(pageSize).all<{
        id: string; category: string; uci: string
        fen_before: string; best_before: string | null; fen_after: string; best_after: string | null
      }>()
    if (!results?.length) break
    const update = db.prepare('UPDATE move_classification SET missed_theme = ?, allowed_theme = ? WHERE id = ?')
    const stmts = results.map((r) => {
      const t = errorThemes(r.category, r.uci, r.fen_before, r.best_before, r.fen_after, r.best_after)
      return update.bind(t.missed ?? 'quiet', t.allowed ?? 'quiet', r.id)
    })
    for (let i = 0; i < stmts.length; i += 100) await db.batch(stmts.slice(i, i + 100))
    total += results.length
    if (results.length < pageSize) break
  }
  for (;;) {
    const { results } = await db.prepare(
      "SELECT id, fen, correct_move FROM puzzle WHERE origin = 'analysis' AND theme IS NULL LIMIT ?",
    ).bind(pageSize).all<{ id: string; fen: string; correct_move: string }>()
    if (!results?.length) break
    const update = db.prepare('UPDATE puzzle SET theme = ? WHERE id = ?')
    const stmts = results.map((p) => update.bind(mainTheme(p.fen, p.correct_move), p.id))
    for (let i = 0; i < stmts.length; i += 100) await db.batch(stmts.slice(i, i + 100))
    if (results.length < pageSize) break
  }
  return total
}

export function initialize(db: D1Database): Promise<unknown> {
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
          eco TEXT,
          time_base_ms INTEGER,
          meta_parsed INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
          UNIQUE(owner_id, pgn_hash)
        )`),
        // 4. position_eval (UC-03, FR-05/06) — fen_norm AK, zobrist index
        db.prepare(`CREATE TABLE IF NOT EXISTS position_eval (
          position_id TEXT PRIMARY KEY,
          fen_norm TEXT UNIQUE NOT NULL,
          zobrist_hash INTEGER NOT NULL DEFAULT 0,
          zobrist64 TEXT,
          eval_cp INTEGER,
          best_move TEXT,
          depth INTEGER,
          source TEXT,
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
          clock_ms INTEGER,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
        // 6. move_classification (UC-03, FR-09)
        db.prepare(`CREATE TABLE IF NOT EXISTS move_classification (
          id TEXT PRIMARY KEY,
          game_move_id TEXT NOT NULL UNIQUE REFERENCES game_move(id) ON DELETE CASCADE,
          category TEXT NOT NULL CHECK(category IN ('blunder','mistake','inaccuracy','good','excellent','book')),
          eval_loss INTEGER NOT NULL DEFAULT 0,
          missed_theme TEXT,
          allowed_theme TEXT,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
        // 7. puzzle (UC-04, FR-09) — analysis puzzles and imported book puzzles
        db.prepare(PUZZLE_TABLE_SQL),
        // 8. puzzle_attempt (UC-05, FR-11/12) + SM-2 support
        db.prepare(`CREATE TABLE IF NOT EXISTS puzzle_attempt (
          id TEXT PRIMARY KEY,
          puzzle_id TEXT NOT NULL REFERENCES puzzle(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id),
          answer TEXT NOT NULL,
          is_correct INTEGER NOT NULL DEFAULT 0,
          kind TEXT NOT NULL DEFAULT 'answer' CHECK(kind IN ('answer','rating')),
          next_review_at INTEGER,
          attempt_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
          algorithm TEXT DEFAULT 'leitner',
          ease_factor REAL DEFAULT 2.5,
          repetitions INTEGER DEFAULT 0,
          interval_days INTEGER DEFAULT 1
        )`),
        // Indexes
        db.prepare('CREATE INDEX IF NOT EXISTS idx_position_zobrist ON position_eval(zobrist_hash)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_game_owner ON game(owner_id, created_at)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_game_move_game ON game_move(game_id, half_move)'),
        // Opening tree joins moves by the position they start from (Q-04: 10k games ~120 ms -> ~20 ms).
        db.prepare('CREATE INDEX IF NOT EXISTS idx_game_move_before ON game_move(position_before_id)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_classification ON puzzle(classification_id)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_attempt_user ON puzzle_attempt(user_id, next_review_at)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_difficulty ON puzzle(difficulty, created_at)'),
        // Access denial log (UC-08, FR-15)
        db.prepare(`CREATE TABLE IF NOT EXISTS access_denial_log (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          resource TEXT NOT NULL,
          reason TEXT NOT NULL,
          attempted_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
        )`),
      ])
      .then(async () => {
        // Ensure optional migration columns exist for existing databases
        await db.prepare('ALTER TABLE puzzle_attempt ADD COLUMN algorithm TEXT DEFAULT "leitner"').run().catch(() => { })
        await db.prepare('ALTER TABLE puzzle_attempt ADD COLUMN ease_factor REAL DEFAULT 2.5').run().catch(() => { })
        await db.prepare('ALTER TABLE puzzle_attempt ADD COLUMN repetitions INTEGER DEFAULT 0').run().catch(() => { })
        await db.prepare('ALTER TABLE puzzle_attempt ADD COLUMN interval_days INTEGER DEFAULT 1').run().catch(() => { })
        await db.prepare("ALTER TABLE puzzle_attempt ADD COLUMN kind TEXT NOT NULL DEFAULT 'answer'").run().catch(() => { })
        // D-11: persist the evaluation source (lichess | minimax | stockfish).
        await db.prepare('ALTER TABLE position_eval ADD COLUMN source TEXT').run().catch(() => { })
        // Real 64-bit Zobrist key (hex TEXT) for transposition-aware opening trees.
        await db.prepare('ALTER TABLE position_eval ADD COLUMN zobrist64 TEXT').run().catch(() => { })
        await db.prepare('CREATE INDEX IF NOT EXISTS idx_position_zobrist64 ON position_eval(zobrist64)').run()
        await backfillZobrist64(db)

        // PGN metadata: ECO tag, base time and per-move clocks (time-trouble stats).
        await db.prepare('ALTER TABLE game ADD COLUMN eco TEXT').run().catch(() => { })
        await db.prepare('ALTER TABLE game ADD COLUMN time_base_ms INTEGER').run().catch(() => { })
        await db.prepare('ALTER TABLE game ADD COLUMN meta_parsed INTEGER NOT NULL DEFAULT 0').run().catch(() => { })
        await db.prepare('ALTER TABLE game_move ADD COLUMN clock_ms INTEGER').run().catch(() => { })
        await backfillPgnMeta(db)

        // Tactical themes of errors (profile by motif) and of analysis puzzles.
        await db.prepare('ALTER TABLE move_classification ADD COLUMN missed_theme TEXT').run().catch(() => { })
        await db.prepare('ALTER TABLE move_classification ADD COLUMN allowed_theme TEXT').run().catch(() => { })
        await backfillThemes(db)

        // Opening repertoire with SM-2 review (chess.ceo-style drills).
        await db.prepare(REPERTOIRE_TABLE_SQL).run()
        // Trainer assignments: "solve N puzzles on theme X by date Y" (ТЗ: trainer tasks).
        await db.prepare(ASSIGNMENT_TABLE_SQL).run()
        await db.prepare('CREATE INDEX IF NOT EXISTS idx_assignment_student ON assignment(student_id, due_at)').run()
        await db.prepare(
          'CREATE INDEX IF NOT EXISTS idx_repertoire_due ON repertoire_move(owner_id, next_review_at)',
        ).run()

        // D-12 + book puzzles: rebuild the old puzzle table when needed.
        await migratePuzzleTable(db)

        // The rebuild drops the old table (and its indexes), so recreate them.
        await db.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_classification ON puzzle(classification_id)').run()
        await db.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_owner ON puzzle(owner_id, origin, created_at)').run()

        // Unique book-puzzle dedupe per owner (partial index keeps analysis puzzles free).
        await db.prepare(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_puzzle_book_dedupe
           ON puzzle(owner_id, source_pgn_hash)
           WHERE origin = 'book'`,
        ).run()

        // Durable analysis queue (QR-01 at scale). Games left mid-analysis by the old
        // fire-and-forget waitUntil flow get a queued job so they are recovered.
        await db.prepare(ANALYSIS_JOB_TABLE_SQL).run()
        await db.prepare(
          'CREATE INDEX IF NOT EXISTS idx_analysis_job_status ON analysis_job(status, lease_until)',
        ).run()
        await db.prepare(
          `INSERT INTO analysis_job (game_id, status, attempts, max_attempts, created_at, updated_at)
           SELECT id, 'queued', 0, ?, ?, ? FROM game WHERE status IN ('importing', 'analyzing')
           ON CONFLICT(game_id) DO NOTHING`,
        ).bind(MAX_ATTEMPTS, Date.now(), Date.now()).run()

        // D-04: one row per trainer/student pair. Keep the active row if any,
        // otherwise the newest, then enforce it with a unique index.
        const now = Date.now()
        await db.prepare(`
          DELETE FROM trainer_student
          WHERE rowid IN (
            SELECT rowid FROM (
              SELECT rowid,
                     ROW_NUMBER() OVER (
                       PARTITION BY trainer_id, student_id
                       ORDER BY (expires_at > ?) DESC, assigned_at DESC, rowid DESC
                     ) AS rn
              FROM trainer_student
            ) WHERE rn > 1
          )
        `).bind(now).run()
        await db.prepare(
          'CREATE UNIQUE INDEX IF NOT EXISTS idx_trainer_student_pair ON trainer_student(trainer_id, student_id)',
        ).run()
        // A1-01: a trainer link needs the student's consent. Existing rows stay
        // active; new trainer links start as 'pending'.
        await db.prepare(
          "ALTER TABLE trainer_student ADD COLUMN status TEXT NOT NULL DEFAULT 'active'",
        ).run().catch(() => { })
      })
      .catch((error) => {
        initialized.delete(db)
        throw error
      })
    initialized.set(db, pending)
  }
  return pending
}
