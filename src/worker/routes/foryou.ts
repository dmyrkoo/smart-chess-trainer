import { Hono } from 'hono'
import type { Context } from '../types.ts'
import { gamePhase } from '../../shared/mistake-stats.ts'
import { ENDGAME_STUDIES } from '../../shared/recommendations.ts'
import {
  describeProfile,
  intraListDiversity,
  phaseOfFen,
  recommend,
  targetDifficulty,
  temporalHitRate,
  themeCoverage,
  userVector,
  type ProfileError,
  type RecItem,
} from '../../shared/recommender.ts'
import type { MoveCategory } from '../../shared/sct-types.ts'

export const forYouRouter = new Hono<Context>()

/** "[UTCDate "2026.11.30"] [UTCTime "23:47:08"]" (or [Date]) → ms; null when missing. */
function playedAt(head: string): number | null {
  const date = head.match(/\[(?:UTCDate|Date)\s+"(\d{4})\.(\d{2})\.(\d{2})"\]/)
  if (!date) return null
  const time = head.match(/\[UTCTime\s+"(\d{2}):(\d{2}):(\d{2})"\]/)
  return Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3]), Number(time?.[1] ?? 0), Number(time?.[2] ?? 0), Number(time?.[3] ?? 0))
}

/** The player's own classified errors with motif, phase and game date (implicit feedback). */
export async function loadProfileErrors(db: D1Database, playerId: string): Promise<ProfileError[]> {
  const { results } = await db.prepare(`
    SELECT gm.half_move, mc.category, pe.fen_norm AS fen_before, mc.missed_theme, mc.allowed_theme,
           substr(g.pgn, 1, 800) AS head, g.created_at
    FROM game g
    JOIN game_move gm ON gm.game_id = g.id
    JOIN move_classification mc ON mc.game_move_id = gm.id
    JOIN position_eval pe ON pe.position_id = gm.position_before_id
    WHERE g.owner_id = ?
      AND mc.category IN ('blunder', 'mistake', 'inaccuracy')
      AND ((g.owner_color = 'w' AND gm.half_move % 2 = 1) OR (g.owner_color = 'b' AND gm.half_move % 2 = 0))
  `).bind(playerId).all<{
    half_move: number; category: string; fen_before: string
    missed_theme: string | null; allowed_theme: string | null; head: string; created_at: number
  }>()
  return (results || []).map((r) => ({
    category: r.category,
    phase: gamePhase(r.half_move, r.fen_before),
    missed_theme: r.missed_theme,
    allowed_theme: r.allowed_theme,
    played_at: playedAt(r.head) ?? r.created_at,
  }))
}

export interface CandidatePuzzleRow {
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
  failed: number
  next_review_at: number | null
}

/** Every puzzle the player can solve (own analysis puzzles and own book puzzles), with attempt history. */
export async function loadCandidatePuzzles(db: D1Database, playerId: string): Promise<CandidatePuzzleRow[]> {
  const { results } = await db.prepare(`
    SELECT p.id, p.fen, p.difficulty, p.origin, p.title, p.theme, gm.game_id, gm.half_move,
           COALESCE(mc.category, 'book') AS category,
           COUNT(CASE WHEN pa.kind = 'answer' THEN 1 END) AS attempts,
           MAX(CASE WHEN pa.is_correct = 1 THEN 1 ELSE 0 END) AS solved,
           COUNT(CASE WHEN pa.kind = 'answer' AND pa.is_correct = 0 THEN 1 END) AS failed,
           MAX(pa.next_review_at) AS next_review_at
    FROM puzzle p
    LEFT JOIN move_classification mc ON mc.id = p.classification_id
    LEFT JOIN game_move gm ON gm.id = mc.game_move_id
    LEFT JOIN game g ON g.id = gm.game_id
    LEFT JOIN puzzle_attempt pa ON pa.puzzle_id = p.id AND pa.user_id = ?
    WHERE (p.origin = 'analysis' AND g.owner_id = ?) OR (p.origin = 'book' AND p.owner_id = ?)
    GROUP BY p.id
  `).bind(playerId, playerId, playerId).all<CandidatePuzzleRow>()
  return results || []
}

function puzzleItem(r: CandidatePuzzleRow, now: number): RecItem {
  return {
    id: r.id,
    kind: 'puzzle',
    title: r.title || (r.origin === 'book' ? 'Вправа з книги' : 'Вправа з вашої партії'),
    theme: r.theme,
    phase: phaseOfFen(r.fen),
    difficulty: r.difficulty,
    history: r.solved ? 1 : r.failed ? -1 : 0,
    due: r.next_review_at === null || r.next_review_at <= now,
  }
}

/** Puzzles ranked for the player (used by GET /api/puzzles/due?for_you=1). */
export async function rankPuzzlesForPlayer(db: D1Database, playerId: string, limit: number): Promise<CandidatePuzzleRow[]> {
  const [errors, rows] = await Promise.all([loadProfileErrors(db, playerId), loadCandidatePuzzles(db, playerId)])
  const now = Date.now()
  const solved = rows.filter((r) => r.solved).length
  const failed = rows.filter((r) => !r.solved && r.failed).length
  const ranked = recommend(userVector(errors), rows.map((r) => puzzleItem(r, now)), {
    k: limit,
    targetDifficulty: targetDifficulty(solved, failed),
  })
  const byId = new Map(rows.map((r) => [r.id, r]))
  return ranked.map((x) => byId.get(x.item.id)!)
}

// GET /api/recommendations?k= — the profile vector, a personal mix of puzzles and
// endgame studies, and offline quality metrics of this very list.
forYouRouter.get('/api/recommendations', async (c) => {
  const player = c.get('player')
  const k = Math.max(1, Math.min(30, Number(c.req.query('k')) || 10))
  const [errors, rows] = await Promise.all([loadProfileErrors(c.env.DB, player.id), loadCandidatePuzzles(c.env.DB, player.id)])
  const now = Date.now()
  const profile = userVector(errors)
  const solved = rows.filter((r) => r.solved).length
  const failed = rows.filter((r) => !r.solved && r.failed).length
  const target = targetDifficulty(solved, failed)

  const studies: RecItem[] = ENDGAME_STUDIES.map((s) => ({
    id: s.id, kind: 'study', title: s.title, theme: s.theme, phase: 'endgame', difficulty: 2, history: 0,
  }))
  const catalogue = [...rows.map((r) => puzzleItem(r, now)), ...studies]
  const items = recommend(profile, catalogue, { k, targetDifficulty: target })

  return c.json({
    errors: errors.length,
    profile: describeProfile(profile),
    target_difficulty: target,
    items: items.map((x) => ({
      ...x,
      // Studies open in the FEN panel; puzzles never leak their answer here.
      fen: x.item.kind === 'study' ? ENDGAME_STUDIES.find((s) => s.id === x.item.id)?.fen : undefined,
    })),
    metrics: {
      catalogue: catalogue.length,
      diversity: intraListDiversity(items),
      coverage: themeCoverage(items, catalogue),
      temporal: temporalHitRate(errors, 3),
    },
  })
})
