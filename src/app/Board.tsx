import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Square, type PieceSymbol } from 'chess.js'
import { Piece } from './Piece'
import {
  ANNOTATION_COLORS,
  EMPTY_ANNOTATIONS,
  annotationColor,
  arrowGeometry,
  isEmpty,
  squareCenter,
  toggleArrow,
  toggleHighlight,
  type Annotations,
} from './lib/annotations'

const names = {
  p: 'пішак',
  n: 'кінь',
  b: 'слон',
  r: 'тура',
  q: 'ферзь',
  k: 'король',
}

function pieceLabel(color: Color, type: PieceSymbol) {
  const side = type === 'r'
    ? color === 'w' ? 'біла' : 'чорна'
    : color === 'w' ? 'білий' : 'чорний'
  return `${side} ${names[type]}`
}

type Drag = {
  from: Square
  x: number
  y: number
  moving: boolean
  startX: number
  startY: number
}

export function Board({
  fen,
  pgn,
  orientation,
  turn,
  enabled,
  bestMove,
  showBestMove = true,
  onMove,
}: {
  fen: string
  pgn: string
  orientation: Color
  turn: Color
  enabled: boolean
  bestMove?: string | null
  showBestMove?: boolean
  onMove: (from: Square, to: Square, promotion?: string) => void
}) {
  const [selection, setSelection] = useState<Square | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [promotion, setPromotion] = useState<{
    from: Square
    to: Square
  } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const chess = useMemo(() => new Chess(fen), [fen])
  const [annotations, setAnnotations] = useState<Annotations>(EMPTY_ANNOTATIONS)
  const rightStart = useRef<Square | null>(null)

  // Annotations belong to a position: any move (FEN change) clears them.
  useEffect(() => {
    setAnnotations(EMPTY_ANNOTATIONS)
  }, [fen])

  const positions = useMemo(() => {
    // Give pieces stable identities across moves, captures, castling and promotion
    // so CSS interpolates positions instead of replacing the board's DOM.
    const replay = new Chess()
    const ids = new Map<Square, string>()
    replay
      .board()
      .flat()
      .forEach((p) => {
        if (p) ids.set(p.square, p.square)
      })
    if (pgn) {
      const history = new Chess()
      history.loadPgn(pgn)
      for (const move of history.history({ verbose: true })) {
        const id = ids.get(move.from) ?? move.from
        ids.delete(move.from)
        ids.set(move.to, id)
        if (move.flags.includes('e'))
          ids.delete(`${move.to[0]}${move.from[1]}` as Square)
        if (move.flags.includes('k') || move.flags.includes('q')) {
          const rank = move.from[1],
            from = `${move.flags.includes('k') ? 'h' : 'a'}${rank}` as Square,
            to = `${move.flags.includes('k') ? 'f' : 'd'}${rank}` as Square
          ids.set(to, ids.get(from) ?? from)
          ids.delete(from)
        }
      }
    }
    return chess
      .board()
      .flat()
      .filter((p) => p !== null)
      .map((p) => ({ ...p, id: ids.get(p.square) ?? p.square }))
  }, [chess, pgn])

  const history = useMemo(() => {
    const game = new Chess()
    if (pgn) game.loadPgn(pgn)
    return game.history({ verbose: true }).at(-1)
  }, [pgn])

  const squares = Array.from(
    { length: 64 },
    (_, i) =>
      `${'abcdefgh'[orientation === 'w' ? i % 8 : 7 - (i % 8)]}${orientation === 'w' ? 8 - Math.floor(i / 8) : 1 + Math.floor(i / 8)}` as Square,
  )

  const selected =
    selection && chess.get(selection)?.color === turn && enabled
      ? selection
      : null

  const legal = selected
    ? chess.moves({ square: selected, verbose: true }).map((m) => m.to)
    : []

  const coordinate = (square: Square) => {
    const file = square.charCodeAt(0) - 97,
      rank = Number(square[1]) - 1
    return {
      x: orientation === 'w' ? file : 7 - file,
      y: orientation === 'w' ? 7 - rank : rank,
    }
  }

  // Best move arrow calculation
  const bestMoveArrow = useMemo(() => {
    if (!showBestMove || !bestMove || bestMove.length < 4) return null
    const from = bestMove.slice(0, 2) as Square
    const to = bestMove.slice(2, 4) as Square
    if (!squares.includes(from) || !squares.includes(to)) return null

    const c1 = coordinate(from)
    const c2 = coordinate(to)
    const x1 = c1.x * 100 + 50
    const y1 = c1.y * 100 + 50
    const x2 = c2.x * 100 + 50
    const y2 = c2.y * 100 + 50

    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.hypot(dx, dy)
    if (len === 0) return null

    // Stop arrow before square center to let arrowhead sit comfortably
    const offset = 26
    const endX = x2 - (dx / len) * offset
    const endY = y2 - (dy / len) * offset

    return { x1, y1, endX, endY, toX: x2, toY: y2, from, to }
  }, [bestMove, showBestMove, orientation, squares])

  const submit = (from: Square, to: Square) => {
    if (!enabled) return
    const moves = chess
      .moves({ square: from, verbose: true })
      .filter((m) => m.to === to)
    if (!moves.length) return
    setSelection(null)
    if (moves.some((m) => m.promotion)) setPromotion({ from, to })
    else onMove(from, to)
  }

  const select = (square: Square) => {
    if (selected && legal.includes(square)) {
      submit(selected, square)
      return
    }
    setSelection(chess.get(square)?.color === turn && enabled ? square : null)
  }

  const atPointer = (x: number, y: number) => {
    const rect = root.current!.getBoundingClientRect()
    const col = Math.floor(((x - rect.left) / rect.width) * 8),
      row = Math.floor(((y - rect.top) / rect.height) * 8)
    return col >= 0 && col < 8 && row >= 0 && row < 8
      ? squares[row * 8 + col]
      : null
  }

  return (
    <div className="board-frame">
      <div
        ref={root}
        className="chess-board"
        role="group"
        aria-label="Шахівниця"
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (event.button === 2) {
            rightStart.current = atPointer(event.clientX, event.clientY)
          } else if (event.button === 0) {
            rightStart.current = null
            if (!isEmpty(annotations)) setAnnotations(EMPTY_ANNOTATIONS)
          }
        }}
        onPointerMove={(event) => {
          if (!drag) return
          setDrag({
            ...drag,
            x: event.clientX,
            y: event.clientY,
            moving:
              drag.moving ||
              Math.hypot(
                event.clientX - drag.startX,
                event.clientY - drag.startY,
              ) > 6,
          })
        }}
        onPointerUp={(event) => {
          if (event.button === 2) {
            const from = rightStart.current
            rightStart.current = null
            const to = atPointer(event.clientX, event.clientY)
            if (from && to) {
              const color = annotationColor(event)
              setAnnotations((prev) =>
                from === to ? toggleHighlight(prev, from, color) : toggleArrow(prev, from, to, color),
              )
            }
            return
          }
          if (!drag) return
          if (drag.moving) {
            const to = atPointer(event.clientX, event.clientY)
            if (to) submit(drag.from, to)
          } else select(drag.from)
          setDrag(null)
        }}
        onPointerCancel={() => setDrag(null)}
      >
        {squares.map((square, i) => {
          const p = chess.get(square),
            light = (square.charCodeAt(0) + Number(square[1])) % 2 === 1
          const last = history?.from === square || history?.to === square
          const isBestTarget = bestMoveArrow?.to === square
          return (
            <button
              key={square}
              className={`square ${light ? 'light' : 'dark'} ${last ? 'last-move' : ''} ${selected === square ? 'selected' : ''} ${isBestTarget ? 'best-move-target' : ''} ${p?.type === 'k' && p.color === chess.turn() && chess.inCheck() ? 'in-check' : ''}`}
              aria-label={p ? `${square}, ${pieceLabel(p.color, p.type)}` : square}
              aria-pressed={selected === square}
              onPointerDown={(event) => {
                if (event.button !== 0 || !enabled) return
                if (p?.color === turn) {
                  event.currentTarget.setPointerCapture(event.pointerId)
                  setDrag({
                    from: square,
                    x: event.clientX,
                    y: event.clientY,
                    startX: event.clientX,
                    startY: event.clientY,
                    moving: false,
                  })
                }
              }}
              onClick={(event) => {
                if (event.detail === 0 || p?.color !== turn) select(square)
              }}
            >
              {i % 8 === 0 && <span className="rank">{square[1]}</span>}
              {i >= 56 && <span className="file">{square[0]}</span>}
              {legal.includes(square) && (
                <span className={p ? 'capture-ring' : 'move-dot'} />
              )}
            </button>
          )
        })}

        {/* SVG Best Move Arrow Layer */}
        {bestMoveArrow && (
          <svg
            className="board-arrows-layer"
            viewBox="0 0 800 800"
            aria-hidden="true"
          >
            <defs>
              <marker
                id="best-move-marker"
                markerWidth="8"
                markerHeight="8"
                refX="5"
                refY="4"
                orient="auto"
              >
                <polygon
                  points="1 1, 7 4, 1 7"
                  fill="#10b981"
                  opacity="0.9"
                />
              </marker>
            </defs>
            <line
              x1={bestMoveArrow.x1}
              y1={bestMoveArrow.y1}
              x2={bestMoveArrow.endX}
              y2={bestMoveArrow.endY}
              stroke="#10b981"
              strokeWidth="16"
              strokeLinecap="round"
              opacity="0.85"
              markerEnd="url(#best-move-marker)"
            />
          </svg>
        )}

        {/* User annotations (right-click highlights, right-drag arrows) */}
        {!isEmpty(annotations) && (
          <svg className="board-annotations-layer" viewBox="0 0 800 800" aria-hidden="true">
            <defs>
              {(Object.keys(ANNOTATION_COLORS) as (keyof typeof ANNOTATION_COLORS)[]).map((c) => (
                <marker
                  key={c}
                  id={`annotation-head-${c}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill={ANNOTATION_COLORS[c]} />
                </marker>
              ))}
            </defs>
            {annotations.highlights.map((h) => {
              const c = squareCenter(h.square, orientation)
              return (
                <circle
                  key={`h-${h.square}`}
                  data-testid={`annotation-highlight-${h.square}`}
                  cx={c.x}
                  cy={c.y}
                  r={44}
                  fill="none"
                  stroke={ANNOTATION_COLORS[h.color]}
                  strokeWidth={8}
                  opacity={0.8}
                />
              )
            })}
            {annotations.arrows.map((a) => {
              const g = arrowGeometry(a.from, a.to, orientation)
              return (
                <line
                  key={`a-${a.from}-${a.to}`}
                  data-testid={`annotation-arrow-${a.from}-${a.to}`}
                  x1={g.x1}
                  y1={g.y1}
                  x2={g.x2}
                  y2={g.y2}
                  stroke={ANNOTATION_COLORS[a.color]}
                  strokeWidth={15}
                  strokeLinecap="round"
                  opacity={0.8}
                  markerEnd={`url(#annotation-head-${a.color})`}
                />
              )
            })}
          </svg>
        )}

        <div className="pieces-layer">
          {positions.map((p) => {
            const pos = coordinate(p.square),
              moving = drag?.from === p.square && drag.moving,
              rect = root.current?.getBoundingClientRect()
            return (
              <div
                key={p.id}
                className={`board-piece ${moving ? 'dragging' : ''}`}
                style={{
                  transform:
                    moving && rect
                      ? `translate(${((drag.x - rect.left) / rect.width) * 800 - 50}%, ${((drag.y - rect.top) / rect.height) * 800 - 50}%)`
                      : `translate(${pos.x * 100}%, ${pos.y * 100}%)`,
                }}
              >
                <Piece type={p.type} color={p.color} />
              </div>
            )
          })}
        </div>

        {promotion && (
          <div
            className="promotion-backdrop"
            role="dialog"
            aria-label="Перетворення пішака"
            aria-modal="true"
          >
            <div className="promotion-choices">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((type) => (
                <button
                  autoFocus={type === 'q'}
                  key={type}
                  aria-label={`Обрати фігуру «${names[type]}»`}
                  onClick={() => {
                    onMove(promotion.from, promotion.to, type)
                    setPromotion(null)
                  }}
                >
                  <Piece type={type} color={turn} />
                </button>
              ))}
              <button
                className="promotion-cancel"
                onClick={() => setPromotion(null)}
              >
                Скасувати
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
