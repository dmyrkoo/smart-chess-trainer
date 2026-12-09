import { Chess, type PieceSymbol } from 'chess.js'
import type { MoveCategory } from './sct-types.ts'
import { CLASSIFICATION_THRESHOLDS } from './sct-types.ts'

const PIECE_UK: Record<PieceSymbol, string> = {
  p: 'пішак',
  n: 'кінь',
  b: 'слон',
  r: 'тура',
  q: 'ферзь',
  k: 'король',
}

/**
 * Generate a concise Ukrainian explanation for a blunder, mistake, or inaccuracy.
 * Uses `chess.js` to inspect `bestMoveBefore` in `fenBefore` (check, mate, capture, promotion).
 */
export function explainMoveMistake(input: {
  san: string
  category: MoveCategory
  evalLoss: number
  bestMoveBefore: string | null
  fenBefore: string
}): string | null {
  const { san, category, evalLoss, bestMoveBefore, fenBefore } = input
  if (category !== 'blunder' && category !== 'mistake' && category !== 'inaccuracy') {
    return null
  }

  const label =
    category === 'blunder' ? 'Зівок' : category === 'mistake' ? 'Помилка' : 'Неточність'

  let bestPart = ''
  if (bestMoveBefore && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestMoveBefore)) {
    try {
      const chess = new Chess(fenBefore)
      const move = chess.move({
        from: bestMoveBefore.slice(0, 2) as never,
        to: bestMoveBefore.slice(2, 4) as never,
        promotion: (bestMoveBefore[4] || undefined) as never,
      })
      if (move) {
        const hints: string[] = []
        if (chess.isCheckmate()) hints.push('мат')
        else if (chess.isCheck()) hints.push('шах')
        if (move.captured) hints.push(`взяття (${PIECE_UK[move.captured]})`)
        if (move.promotion) hints.push(`перетворення на ${PIECE_UK[move.promotion]}`)
        const hintStr = hints.length > 0 ? ` (${hints.join(', ')})` : ''
        bestPart = ` Краще було зіграти ${move.san}${hintStr}.`
      }
    } catch {
      // Ignore invalid FEN/bestMove gracefully
    }
  }

  return `${label} (${san}): втрата ${evalLoss} с.п.${bestPart}`
}

export interface ClassificationInput {
  halfMove: number
  san: string
  uci: string
  scoreBefore: number
  scoreAfter: number
  bestMoveBefore: string | null
}

export interface ClassificationOutput {
  category: MoveCategory
  evalLoss: number
}

export function classifyMove(input: ClassificationInput): ClassificationOutput {
  const { halfMove, uci, scoreBefore, scoreAfter, bestMoveBefore } = input
  const isWhite = halfMove % 2 === 1

  let rawLoss = isWhite ? scoreBefore - scoreAfter : scoreAfter - scoreBefore
  if (rawLoss < 0) rawLoss = 0
  const evalLoss = Math.round(rawLoss)

  // Book is only assigned when the move is not a significant loss (D-06 fix):
  // a forced "book" label on the first 5 half-moves would hide early blunders.
  if (halfMove <= CLASSIFICATION_THRESHOLDS.book_moves && evalLoss <= CLASSIFICATION_THRESHOLDS.inaccuracy) {
    return { category: 'book', evalLoss }
  }

  if (bestMoveBefore && uci === bestMoveBefore && evalLoss <= 10) {
    return { category: 'excellent', evalLoss }
  }

  if (evalLoss > CLASSIFICATION_THRESHOLDS.blunder) {
    return { category: 'blunder', evalLoss }
  }
  if (evalLoss > CLASSIFICATION_THRESHOLDS.mistake) {
    return { category: 'mistake', evalLoss }
  }
  if (evalLoss > CLASSIFICATION_THRESHOLDS.inaccuracy) {
    return { category: 'inaccuracy', evalLoss }
  }

  return { category: 'good', evalLoss }
}
