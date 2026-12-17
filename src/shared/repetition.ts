import { REPETITION_INTERVALS } from './sct-types.ts'

export const MS_PER_DAY = 86_400_000

// ── Leitner Spaced Repetition (UC-05/06, FR-12/13) ───────────────

/**
 * Обчислює мітку часу наступного повторення за системою Лейтнера.
 * Інтервали у днях: [1, 3, 7, 14, 30].
 * - Правильна відповідь: перехід на поточний рівень (now + interval[level] днів).
 * - Помилка: скидання на рівень 0 (повторення через 1 день).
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

// ── SuperMemo SM-2 Algorithm (Anki-style) ─────────────────────────

export type SM2Rating = 'again' | 'hard' | 'good' | 'easy'

export interface SM2State {
  repetitions: number
  easeFactor: number
  intervalDays: number
}

export interface SM2Result extends SM2State {
  nextReviewAt: number
}

const RATING_TO_QUALITY: Record<SM2Rating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
}

/**
 * Обчислює розклад наступного повторення за алгоритмом SuperMemo SM-2.
 * Фактор легкості (EF) починається з 2.5 і не опускається нижче 1.3.
 * Шкала якості відповіді:
 *  - 0–2 (або 'again'): невдале повторення, скидання repetitions до 0, інтервал = 1 день
 *  - 3 ('hard'): пройдено із зусиллям, незначне зниження EF
 *  - 4 ('good'): нормальна відповідь, стандартне оновлення EF
 *  - 5 ('easy'): ідеальна відповідь, підвищення EF і довший інтервал
 */
export function calculateSM2(
  ratingOrQuality: SM2Rating | number,
  state: Partial<SM2State> = {},
  now = Date.now(),
): SM2Result {
  const quality =
    typeof ratingOrQuality === 'number'
      ? Math.max(0, Math.min(5, Math.round(ratingOrQuality)))
      : RATING_TO_QUALITY[ratingOrQuality] ?? 3

  let repetitions = state.repetitions ?? 0
  let easeFactor = state.easeFactor ?? 2.5
  let intervalDays = state.intervalDays ?? 0

  if (quality < 3) {
    // Failed: reset repetitions, review next day
    repetitions = 0
    intervalDays = 1
  } else {
    // Passed: advance repetition count and compute interval
    if (repetitions === 0) {
      intervalDays = 1
    } else if (repetitions === 1) {
      intervalDays = 6
    } else {
      intervalDays = Math.round(intervalDays * easeFactor)
    }
    repetitions += 1
  }

  // Update Ease Factor: EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  const qDiff = 5 - quality
  const easeAdjustment = 0.1 - qDiff * (0.08 + qDiff * 0.02)
  easeFactor += easeAdjustment
  if (easeFactor < 1.3) {
    easeFactor = 1.3
  }
  // Round EF to 2 decimal places
  easeFactor = Math.round(easeFactor * 100) / 100

  const nextReviewAt = now + Math.max(1, intervalDays) * MS_PER_DAY

  return {
    repetitions,
    easeFactor,
    intervalDays,
    nextReviewAt,
  }
}

// ── Unified Review Schedule Interface ─────────────────────────────

export type RepetitionAlgorithm = 'leitner' | 'sm2'

export interface ReviewScheduleItem {
  id: string
  puzzle_id: string
  difficulty: number
  category: string
  next_review_at: number
  bucket: 'overdue' | 'today' | 'tomorrow' | 'this_week' | 'later'
}

/**
 * Розподіляє час наступного повторення за часовими кошиками:
 * 'overdue' (минуле), 'today' (сьогодні), 'tomorrow' (+1 день), 'this_week' (до 7 днів), 'later' (пізніше).
 */
export function categorizeScheduleBucket(
  nextReviewAt: number,
  now = Date.now(),
): 'overdue' | 'today' | 'tomorrow' | 'this_week' | 'later' {
  // Any timestamp in the past is overdue (D-08 fix).
  if (nextReviewAt < now) return 'overdue'
  // Round to the nearest calendar day so an exact +1 day schedule
  // (now + 86400000) lands in 'tomorrow', not 'today'.
  const diffDays = Math.round((nextReviewAt - now) / MS_PER_DAY)
  if (diffDays === 0) return 'today'
  if (diffDays === 1) return 'tomorrow'
  if (diffDays <= 7) return 'this_week'
  return 'later'
}
