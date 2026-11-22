import { Chess } from 'chess.js'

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

  return {
    classification_id: classificationId,
    fen,
    correct_move: bestMove,
    difficulty: calculateDifficulty(evalLoss),
  }
}
