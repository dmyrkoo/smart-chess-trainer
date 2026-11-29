// src/shared/repetition.ts (рядки 75–99)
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
  easeFactor = easeFactor + (0.1 - qDiff * (0.08 + qDiff * 0.02))
  if (easeFactor < 1.3) {
    easeFactor = 1.3
  }
  // Round EF to 2 decimal places
  easeFactor = Math.round(easeFactor * 100) / 100
