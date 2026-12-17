import { formatUkNumber } from '../lib/format-uk'
import { useMemo } from 'react'
import type { Color } from 'chess.js'

export interface EvalBarProps {
  scoreCp: number | null
  orientation?: Color
  className?: string
}

export function EvalBar({
  scoreCp,
  orientation = 'w',
  className = '',
}: EvalBarProps) {
  const { whitePct, displayLabel, isMate } = useMemo<{
    whitePct: number
    displayLabel: string
    isMate: boolean
  }>(() => {
    if (scoreCp === null || scoreCp === undefined) {
      return { whitePct: 50, displayLabel: '—', isMate: false }
    }

    // Checkmate evaluations (Lichess encodes mate in centipawns around ±10000)
    if (scoreCp >= 9000) {
      const movesToMate = Math.max(1, Math.round((10000 - scoreCp) / 100))
      return { whitePct: 100, displayLabel: `M${movesToMate}`, isMate: true }
    }
    if (scoreCp <= -9000) {
      const movesToMate = Math.max(1, Math.round((10000 + scoreCp) / 100))
      return { whitePct: 0, displayLabel: `-M${movesToMate}`, isMate: true }
    }

    // Centipawn evaluation mapped onto a 5%..95% winning-chance scale.
    const pawns = scoreCp / 100
    const clampedPawns = Math.max(-10, Math.min(10, pawns))
    const pct = 50 + (clampedPawns / 10) * 45
    const whitePct = Math.max(5, Math.min(95, pct))

    const sign = pawns > 0 ? '+' : ''
    const displayLabel = `${sign}${formatUkNumber(pawns, 1)}`

    return { whitePct, displayLabel, isMate: false }
  }, [scoreCp])

  // White's share is anchored to the bottom when White is at the bottom of the
  // board (orientation 'w'), and to the top when the board is flipped.
  const whiteAtBottom = orientation === 'w'
  const fillStyle: React.CSSProperties = whiteAtBottom
    ? { height: `${whitePct}%`, bottom: 0 }
    : { height: `${whitePct}%`, top: 0 }

  return (
    <div
      className={`eval-bar-container ${className}`}
      role="meter"
      aria-label={`Оцінка позиції: ${displayLabel}`}
      aria-valuenow={scoreCp ?? 0}
      aria-valuemin={-1000}
      aria-valuemax={1000}
    >
      <div className="eval-bar-track">
        <div className="eval-bar-fill white" style={fillStyle} />
        <span className={`eval-bar-label ${isMate ? 'eval-mate' : ''}`}>
          {displayLabel}
        </span>
      </div>
    </div>
  )
}
