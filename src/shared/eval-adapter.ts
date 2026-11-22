import { Chess, type PieceSymbol, type Square } from 'chess.js'

export const DEMO_ADAPTER = true

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
}

function squareBonus(square: Square, color: 'w' | 'b', type: PieceSymbol): number {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  const distFromCenter = Math.abs(file - 3.5) + Math.abs(rank - 3.5)
  const centerBonus = Math.round((7 - distFromCenter) * 4)

  let advanceBonus = 0
  if (type === 'p') {
    advanceBonus = color === 'w' ? rank * 5 : (7 - rank) * 5
  }

  return centerBonus + advanceBonus
}

export function evaluatePositionStatic(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -10000 : 10000
  }
  if (chess.isDraw()) {
    return 0
  }

  let totalScore = 0
  const board = chess.board()
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c]
      if (!piece) continue
      const val = PIECE_VALUES[piece.type] + squareBonus(piece.square, piece.color, piece.type)
      if (piece.color === 'w') {
        totalScore += val
      } else {
        totalScore -= val
      }
    }
  }
  return totalScore
}

export interface EvalResult {
  score_cp: number
  best_move: string | null
  depth: number
}

/**
 * Deterministic centipawn evaluation with 1-ply search for best move.
 */
export function evaluatePosition(fen: string): EvalResult {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) {
    return {
      score_cp: chess.turn() === 'w' ? -10000 : 10000,
      best_move: null,
      depth: 1,
    }
  }
  if (chess.isDraw()) {
    return {
      score_cp: 0,
      best_move: null,
      depth: 1,
    }
  }

  const turn = chess.turn()
  const moves = chess.moves({ verbose: true })
  if (moves.length === 0) {
    return { score_cp: 0, best_move: null, depth: 1 }
  }

  let bestMoveUci: string | null = null
  let bestScore = turn === 'w' ? -Infinity : Infinity

  for (const m of moves) {
    chess.move({ from: m.from, to: m.to, promotion: m.promotion })
    const score = evaluatePositionStatic(chess)
    chess.undo()

    const uci = `${m.from}${m.to}${m.promotion || ''}`
    if (turn === 'w') {
      if (score > bestScore) {
        bestScore = score
        bestMoveUci = uci
      }
    } else {
      if (score < bestScore) {
        bestScore = score
        bestMoveUci = uci
      }
    }
  }

  const currentScore = evaluatePositionStatic(chess)

  return {
    score_cp: currentScore,
    best_move: bestMoveUci || `${moves[0].from}${moves[0].to}${moves[0].promotion || ''}`,
    depth: 1,
  }
}
