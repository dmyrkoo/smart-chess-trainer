import { useMemo } from 'react'
import type { MoveCategory } from '../../shared/sct-types.ts'

export interface EvalChartPoint {
  halfMove: number
  san: string
  evalCp: number
  category?: MoveCategory
}

export interface EvalChartProps {
  moves: EvalChartPoint[]
  currentIndex: number | null
  onSelectMove: (index: number) => void
  height?: number
}

export function EvalChart({
  moves,
  currentIndex,
  onSelectMove,
  height = 90,
}: EvalChartProps) {
  const width = 600

  const { points, zeroY, pathD, markers } = useMemo(() => {
    if (!moves || moves.length === 0) {
      return { points: [], zeroY: height / 2, pathD: '', markers: [] }
    }

    const n = moves.length
    const zeroY = height / 2
    const maxPawn = 8 // ±8 pawns scale
    const stepX = width / Math.max(1, n - 1)

    const coords = moves.map((m, idx) => {
      const pawns = m.evalCp / 100
      const clamped = Math.max(-maxPawn, Math.min(maxPawn, pawns))
      // Positive advantage (White) goes up (lower Y)
      const y = zeroY - (clamped / maxPawn) * (zeroY - 6)
      const x = idx * stepX
      return { x, y, ...m, idx }
    })

    // Construct SVG path
    let d = `M 0 ${coords[0].y}`
    for (let i = 1; i < coords.length; i++) {
      d += ` L ${coords[i].x.toFixed(1)} ${coords[i].y.toFixed(1)}`
    }

    // Filter markers for blunders, mistakes, inaccuracies
    const markers = coords.filter((c) =>
      ['blunder', 'mistake', 'inaccuracy'].includes(c.category || ''),
    )

    return { points: coords, zeroY, pathD: d, markers }
  }, [moves, height, width])

  if (moves.length === 0) return null

  const currentCoord = currentIndex !== null && points[currentIndex] ? points[currentIndex] : null

  return (
    <div className="eval-chart-container">
      <div className="eval-chart-header">
        <span className="eval-chart-title">Графік коливання переваги</span>
        <div className="eval-chart-legend">
          <span className="legend-item"><span className="legend-dot blunder" /> Зівок</span>
          <span className="legend-item"><span className="legend-dot mistake" /> Помилка</span>
          <span className="legend-item"><span className="legend-dot inaccuracy" /> Неточність</span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="eval-chart-svg"
        preserveAspectRatio="none"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const clickX = e.clientX - rect.left
          const ratio = Math.max(0, Math.min(1, clickX / rect.width))
          const targetIdx = Math.round(ratio * (moves.length - 1))
          onSelectMove(targetIdx)
        }}
      >
        <defs>
          <linearGradient id="evalGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
            <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        {/* Center zero line (Equality) */}
        <line
          x1="0"
          y1={zeroY}
          x2={width}
          y2={zeroY}
          stroke="rgba(255, 255, 255, 0.2)"
          strokeDasharray="4 4"
          strokeWidth="1"
        />

        {/* Advantage curve */}
        <path
          d={pathD}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Error markers */}
        {markers.map((m) => {
          const color =
            m.category === 'blunder'
              ? '#ef4444'
              : m.category === 'mistake'
                ? '#f97316'
                : '#eab308'
          return (
            <circle
              key={m.halfMove}
              cx={m.x}
              cy={m.y}
              r="4.5"
              fill={color}
              stroke="#0f172a"
              strokeWidth="1.5"
            />
          )
        })}

        {/* Current move vertical cursor */}
        {currentCoord && (
          <g>
            <line
              x1={currentCoord.x}
              y1="0"
              x2={currentCoord.x}
              y2={height}
              stroke="#ffffff"
              strokeWidth="2"
              opacity="0.8"
            />
            <circle
              cx={currentCoord.x}
              cy={currentCoord.y}
              r="5"
              fill="#ffffff"
              stroke="#38bdf8"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>
    </div>
  )
}
