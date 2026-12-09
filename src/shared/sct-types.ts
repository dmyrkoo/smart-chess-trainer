// Smart Chess Trainer — Domain types (FR-01..FR-15)
// Shared between worker (server) and app (client).

// ── Union types ──────────────────────────────────────────────────

export type UserRole = 'player' | 'trainer' | 'admin'
/** API status. 'queued' = durable analysis job waiting; 'importing' is the legacy stored form. */
export type GameStatus = 'queued' | 'importing' | 'analyzing' | 'complete' | 'failed'
export type OwnerColor = 'w' | 'b'
export type EvalStatus = 'pending' | 'evaluated' | 'failed'
export type MoveCategory =
  | 'blunder'
  | 'mistake'
  | 'inaccuracy'
  | 'good'
  | 'excellent'
  | 'book'

// ── Table interfaces ─────────────────────────────────────────────

/** users — authenticated or guest player / trainer / admin */
export interface User {
  id: string
  name: string
  role: UserRole
  token_hash: string
  sub: string | null
  expires_at: number
  created_at: number
}

/** trainer_student — time-bounded training link (UC-07, FR-14); the student confirms it (A1-01) */
export interface TrainerStudent {
  trainer_id: string
  student_id: string
  assigned_at: number
  expires_at: number
  status: 'pending' | 'active' | 'declined'
}

/** game — imported PGN with analysis status (UC-01, FR-01/08) */
export interface Game {
  id: string
  owner_id: string
  pgn: string
  owner_color: OwnerColor
  status: GameStatus
  move_count: number
  pgn_hash: string
  created_at: number
}

/** game_move — single half-move in a game (UC-01, FR-04) */
export interface GameMove {
  id: string
  game_id: string
  half_move: number
  san: string
  uci: string
  position_before_id: string
  position_after_id: string
  created_at: number
}

/** position_eval — cached FEN evaluation (UC-03, FR-05/06) */
export interface PositionEval {
  position_id: string
  fen_norm: string
  zobrist_hash: number
  eval_cp: number | null
  best_move: string | null
  depth: number | null
  source?: 'tablebase' | 'lichess' | 'chessdb' | 'stockfish' | 'minimax' | null
  status: EvalStatus
  evaluated_at: number | null
}

/** move_classification — quality label for a half-move (UC-03, FR-09) */
export interface MoveClassification {
  id: string
  game_move_id: string
  category: MoveCategory
  eval_loss: number
  created_at: number
}

/** puzzle — tactical exercise generated from a blunder/mistake (UC-04, FR-09) */
export interface Puzzle {
  id: string
  classification_id: string
  fen: string
  correct_move: string
  difficulty: number
  created_at: number
}

/** puzzle_attempt — a player's answer to a puzzle (UC-05, FR-11/12) */
export interface PuzzleAttempt {
  id: string
  puzzle_id: string
  user_id: string
  answer: string
  is_correct: number // 0 | 1 (D1/SQLite boolean)
  kind?: 'answer' | 'rating'
  next_review_at: number | null
  attempt_at: number
  algorithm?: 'leitner' | 'sm2'
  ease_factor?: number
  repetitions?: number
  interval_days?: number
}

// ── API payloads ────────────────────────────────────────────────

export interface Session {
  id: string
  name: string
  role: UserRole
  signedIn: boolean
  authEnabled: boolean
}

/** FR-08 — import / analysis status with counters */
export interface GameAnalysisStatus {
  game_id: string
  status: GameStatus
  move_count: number
  positions_total: number
  positions_evaluated: number
  positions_unevaluated: number
}

/** Public game summary returned by list / detail endpoints */
export interface GameSummary {
  id: string
  pgn: string
  owner_color: OwnerColor
  status: GameStatus
  move_count: number
  created_at: number
  blunders: number
  mistakes: number
  inaccuracies: number
  puzzle_count: number
}

/** Puzzle with solving context */
export interface PuzzleView {
  id: string
  fen: string
  correct_move?: string
  solution_length?: number
  difficulty: number
  /** `analysis` puzzles come from a game; `book` puzzles come from a PGN book. */
  origin?: 'analysis' | 'book'
  title?: string | null
  theme?: string | null
  solved: boolean
  attempts: number
  next_review_at: number | null
  game_id: string | null
  half_move: number | null
  category: MoveCategory
  ease_factor?: number
  repetitions?: number
  interval_days?: number
}

/** Trainer progress for a student (UC-07, FR-14) */
export interface StudentProgress {
  student_id: string
  student_name: string
  games_count: number
  accuracy_pct: number
  puzzles_total: number
  puzzles_solved: number
  avg_attempts: number
  improvement_trend: number // positive = improving
}

// ── Classification thresholds (open decision, documented assumption) ─

export const CLASSIFICATION_THRESHOLDS = {
  book_moves: 5,
  blunder: 200,
  mistake: 100,
  inaccuracy: 50,
} as const

// ── Spaced repetition intervals in days (open decision, Leitner) ──

export const REPETITION_INTERVALS = [1, 3, 7, 14, 30] as const
