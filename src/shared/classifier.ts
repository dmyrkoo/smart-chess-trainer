import type { MoveCategory } from './sct-types.ts'
import { CLASSIFICATION_THRESHOLDS } from './sct-types.ts'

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

  if (halfMove <= CLASSIFICATION_THRESHOLDS.book_moves) {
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
