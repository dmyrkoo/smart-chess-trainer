import { Chess } from 'chess.js'
import { evaluatePosition, scoreBeyond } from './eval-adapter.ts'

/**
 * Tactical suitability filter (UC-04, FR-09).
 * Puzzles should have tactical substance:
 * - Reject if fewer than 6 pieces total on board (too simplified / bare endgames)
 * - Reject if only kings and pawns (pawn endgames are not tactical puzzle material)
 */
export function isTacticallySuitable(fen: string): boolean {
  try {
    const chess = new Chess(fen)
    const board = chess.board().flat().filter((p) => p !== null)

    // At least 6 pieces on the board
    if (board.length < 6) return false

    // Check for minor or major pieces (not just Kings and Pawns)
    const tacticalPieces = board.filter((p) => p.type !== 'k' && p.type !== 'p')
    if (tacticalPieces.length === 0) return false

    return true
  } catch {
    return false
  }
}

/**
 * Determine puzzle difficulty based on eval loss:
 * Higher blunder loss = easier to spot tactical mistake.
 */
export function calculateDifficulty(evalLoss: number): number {
  if (evalLoss >= 400) return 1 // Big blunder (hanging queen/rook)
  if (evalLoss >= 250) return 2 // Clear tactical mistake
  if (evalLoss >= 150) return 3 // Moderate mistake
  return 4 // Tricky inaccuracy/mistake
}

// ── Unique-solution check (ТЗ: a puzzle must have exactly one winning answer) ──

/** The answer must beat every alternative by at least 1.5 pawns (from the mover's side). */
export const UNIQUE_MARGIN_CP = 150
const MATE_CP = 9000

export interface UniquenessResult {
  unique: boolean
  /** A move that scores within the margin of the answer (it would also "solve" it). */
  alternative: string | null
}

/**
 * Checks that the expected answer is clearly the only good move. The answer is
 * scored with a 2-ply alpha-beta search (reply + capture quiescence); every
 * other move only gets a null-window test against "answer − 1.5 pawns", and the
 * check stops at the first such alternative. A mating answer is unique unless
 * another move also mates. Deep quiet answers the shallow search cannot see are
 * rejected too, which is intended: puzzles should be unambiguous.
 */
export function checkUniqueSolution(fen: string, correctUci: string): UniquenessResult {
  const chess = new Chess(fen)
  const white = chess.turn() === 'w'
  const legal = chess.moves({ verbose: true })
  const answer = legal.find((m) => `${m.from}${m.to}${m.promotion ?? ''}` === correctUci)
  if (!answer) return { unique: false, alternative: null }

  chess.move({ from: answer.from, to: answer.to, promotion: answer.promotion })
  const correctWhite = chess.isCheckmate() ? (white ? 10000 : -10000) : evaluatePosition(chess.fen(), 1).score_cp
  chess.undo()
  const correct = white ? correctWhite : -correctWhite
  // Another mate also "solves" a mating puzzle; otherwise anything within the margin does.
  const bar = correct >= MATE_CP ? MATE_CP : correct - UNIQUE_MARGIN_CP + 1

  for (const m of legal) {
    if (m === answer) continue
    chess.move({ from: m.from, to: m.to, promotion: m.promotion })
    const good = chess.isCheckmate()
      ? true
      : white
        ? scoreBeyond(chess.fen(), 1, bar, true)
        : scoreBeyond(chess.fen(), 1, -bar, false)
    chess.undo()
    if (good) return { unique: false, alternative: `${m.from}${m.to}${m.promotion ?? ''}` }
  }
  return { unique: true, alternative: null }
}

export interface GeneratedPuzzle {
  classification_id: string
  fen: string
  correct_move: string
  difficulty: number
}

export function generatePuzzleCandidate(
  classificationId: string,
  fen: string,
  bestMove: string | null,
  evalLoss: number,
): GeneratedPuzzle | null {
  if (!bestMove) return null
  if (!isTacticallySuitable(fen)) return null
  if (!checkUniqueSolution(fen.split(' ').length >= 6 ? fen : `${fen} 0 1`, bestMove).unique) return null

  return {
    classification_id: classificationId,
    fen,
    correct_move: bestMove,
    difficulty: calculateDifficulty(evalLoss),
  }
}
