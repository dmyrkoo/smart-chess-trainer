// Lichess-style board annotations: right-click highlights a square,
// right-drag draws an arrow. Plain = green, Shift = red, Alt/Ctrl = blue.
// Drawing the identical annotation again removes it.

export type AnnotationColor = 'green' | 'red' | 'blue'

export interface Highlight {
  square: string
  color: AnnotationColor
}

export interface Arrow {
  from: string
  to: string
  color: AnnotationColor
}

export interface Annotations {
  highlights: Highlight[]
  arrows: Arrow[]
}

export const EMPTY_ANNOTATIONS: Annotations = { highlights: [], arrows: [] }

export const ANNOTATION_COLORS: Record<AnnotationColor, string> = {
  green: '#15781b',
  red: '#882020',
  blue: '#003088',
}

export function annotationColor(mods: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean }): AnnotationColor {
  if (mods.shiftKey) return 'red'
  if (mods.altKey || mods.ctrlKey) return 'blue'
  return 'green'
}

export function toggleHighlight(a: Annotations, square: string, color: AnnotationColor): Annotations {
  const existing = a.highlights.find((h) => h.square === square)
  const rest = a.highlights.filter((h) => h.square !== square)
  const highlights = existing && existing.color === color ? rest : [...rest, { square, color }]
  return { ...a, highlights }
}

export function toggleArrow(a: Annotations, from: string, to: string, color: AnnotationColor): Annotations {
  if (from === to) return toggleHighlight(a, from, color)
  const existing = a.arrows.find((x) => x.from === from && x.to === to)
  const rest = a.arrows.filter((x) => !(x.from === from && x.to === to))
  const arrows = existing && existing.color === color ? rest : [...rest, { from, to, color }]
  return { ...a, arrows }
}

export function isEmpty(a: Annotations): boolean {
  return a.highlights.length === 0 && a.arrows.length === 0
}

/** Square centre in the 800×800 board viewBox for the given orientation. */
export function squareCenter(square: string, orientation: 'w' | 'b'): { x: number; y: number } {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  const col = orientation === 'w' ? file : 7 - file
  const row = orientation === 'w' ? 7 - rank : rank
  return { x: col * 100 + 50, y: row * 100 + 50 }
}

/** Arrow from square centre to just before the target centre (room for the head). */
export function arrowGeometry(from: string, to: string, orientation: 'w' | 'b', headRoom = 30) {
  const a = squareCenter(from, orientation)
  const b = squareCenter(to, orientation)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  return {
    x1: a.x,
    y1: a.y,
    x2: b.x - (dx / len) * headRoom,
    y2: b.y - (dy / len) * headRoom,
    tipX: b.x,
    tipY: b.y,
  }
}
