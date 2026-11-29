// src/shared/classifier.ts (рядки 18–37)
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
