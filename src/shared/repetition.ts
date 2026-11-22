import { REPETITION_INTERVALS } from './sct-types.ts'

const MS_PER_DAY = 86_400_000

/**
 * Calculates next review timestamp using the Leitner spaced repetition system (UC-05/06, FR-12/13).
 * Intervals in days: [1, 3, 7, 14, 30]
 * - Correct answer: advance level, schedule for now + interval[level] days
 * - Wrong answer: reset to level 0 (review in 1 day)
 */
export function calculateNextReview(
  isCorrect: boolean,
  currentLevel = 0,
  now = Date.now(),
): number {
  if (!isCorrect) {
    // Reset to level 0: review tomorrow
    return now + REPETITION_INTERVALS[0] * MS_PER_DAY
  }

  const level = Math.min(
    Math.max(0, currentLevel),
    REPETITION_INTERVALS.length - 1,
  )
  const days = REPETITION_INTERVALS[level]
  return now + days * MS_PER_DAY
}

export interface ReviewScheduleItem {
  id: string
  puzzle_id: string
  difficulty: number
  category: string
  next_review_at: number
  bucket: 'overdue' | 'today' | 'tomorrow' | 'this_week' | 'later'
}

export function categorizeScheduleBucket(
  nextReviewAt: number,
  now = Date.now(),
): 'overdue' | 'today' | 'tomorrow' | 'this_week' | 'later' {
  const diffDays = Math.floor((nextReviewAt - now) / MS_PER_DAY)
  if (diffDays < 0) return 'overdue'
  if (diffDays === 0) return 'today'
  if (diffDays === 1) return 'tomorrow'
  if (diffDays <= 7) return 'this_week'
  return 'later'
}
