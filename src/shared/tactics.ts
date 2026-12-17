import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'

/**
 * Tactical motifs of a move, detected with simple board geometry (no search).
 * The slugs match the free-form `theme` of book puzzles, so the same names
 * drive the mistakes profile, analysis puzzles and the puzzle filter.
 */
export type TacticTheme =
  | 'mate'
  | 'back-rank'
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered'
  | 'hanging'
  | 'promotion'

export const THEME_UA: Record<TacticTheme | 'quiet', string> = {
  mate: 'Мат',
  'back-rank': 'Мат по останній горизонталі',
  fork: 'Виделка',
  pin: 'Звʼязка',
  skewer: 'Лінійний удар',
  discovered: 'Розкрита атака',
  hanging: 'Незахищена фігура',
  promotion: 'Проведення пішака',
  quiet: 'Без явної тактики',
}

/** Order used when a move has several motifs: the first one is the "main" theme. */
export const THEME_PRIORITY: TacticTheme[] = ['back-rank', 'mate', 'fork', 'skewer', 'pin', 'discovered', 'promotion', 'hanging']

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

const FILES = 'abcdefgh'
const sq = (f: number, r: number) => `${FILES[f]}${r + 1}` as Square
const coords = (s: Square) => [FILES.indexOf(s[0]), Number(s[1]) - 1] as const

const DIRS: Record<'b' | 'r' | 'q', Array<[number, number]>> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
}

const opposite = (c: Color): Color => (c === 'w' ? 'b' : 'w')

/** Squares of `color`'s pieces attacked by the piece standing on `from` (geometry only). */
function attackedBy(chess: Chess, from: Square): Square[] {
  const piece = chess.get(from)
  if (!piece) return []
  const enemy = opposite(piece.color)
  const out: Square[] = []
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === enemy && chess.attackers(cell.square, piece.color).includes(from)) out.push(cell.square)
    }
  }
  return out
}

const defended = (chess: Chess, square: Square, by: Color) => chess.isAttacked(square, by)

/** Slider lines from `from`: the first two pieces met along each ray. */
function rays(chess: Chess, from: Square, type: 'b' | 'r' | 'q') {
  const [f0, r0] = coords(from)
  const lines: Array<Array<{ square: Square; type: PieceSymbol; color: Color }>> = []
  for (const [df, dr] of DIRS[type]) {
    const seen: Array<{ square: Square; type: PieceSymbol; color: Color }> = []
    let f = f0 + df
    let r = r0 + dr
    while (f >= 0 && f < 8 && r >= 0 && r < 8 && seen.length < 2) {
      const p = chess.get(sq(f, r))
      if (p) seen.push({ square: sq(f, r), type: p.type, color: p.color })
      f += df
      r += dr
    }
    lines.push(seen)
  }
  return lines
}

/**
 * Motifs created by playing `uci` in `fen`. Returns an empty list for quiet
 * moves. The detection is deliberately simple and explainable: it looks at
 * what the moved piece attacks, at lines through it, at newly opened lines
 * and at what is left undefended — the same cues a coach names.
 */
export function detectThemes(fen: string, uci: string | null | undefined): TacticTheme[] {
  if (!uci || uci.length < 4) return []
  let chess: Chess
  try {
    chess = new Chess(fen.split(' ').length >= 6 ? fen : `${fen} 0 1`)
  } catch {
    return []
  }
  const me = chess.turn()
  const them = opposite(me)
  const from = uci.slice(0, 2) as Square
  const to = uci.slice(2, 4) as Square
  const before = new Chess(chess.fen())
  let move
  try {
    move = chess.move({ from, to, promotion: uci[4] })
  } catch {
    return []
  }
  const themes = new Set<TacticTheme>()

  if (chess.isCheckmate()) {
    themes.add('mate')
    const king = chess.board().flat().find((p) => p?.type === 'k' && p.color === them)
    const backRank = them === 'w' ? '1' : '8'
    if (king && king.square[1] === backRank && (move.piece === 'r' || move.piece === 'q') && to[1] === backRank) {
      themes.add('back-rank')
    }
  }

  if (move.promotion || (move.piece === 'p' && to[1] === (me === 'w' ? '7' : '2'))) {
    themes.add('promotion')
  }

  // Winning material outright: the captured piece was not defended, or it was worth more.
  if (move.captured) {
    const recapture = defended(chess, to, them)
    if (!recapture || VALUE[move.captured] > VALUE[move.piece]) themes.add('hanging')
  }

  // Fork: the moved piece hits two targets that each lose material (or the king).
  const moverValue = VALUE[move.piece]
  const targets = attackedBy(chess, to).filter((s) => {
    const p = chess.get(s)!
    return p.type === 'k' || VALUE[p.type] > moverValue || !defended(chess, s, them)
  }).filter((s) => chess.get(s)!.type !== 'p')
  if (targets.length >= 2 && !(defended(chess, to, them) && !chess.inCheck() && moverValue >= 9)) themes.add('fork')

  // Pin / skewer along the moved slider's lines.
  if (move.piece === 'b' || move.piece === 'r' || move.piece === 'q') {
    for (const [first, second] of rays(chess, to, move.piece)) {
      if (!first || !second || first.color !== them || second.color !== them) continue
      // Absolute pin to the king, or a relative pin to a rook/queen worth more than the pinned piece.
      if (second.type === 'k' || (VALUE[second.type] >= 5 && VALUE[second.type] > VALUE[first.type])) themes.add('pin')
      else if ((first.type === 'k' || first.type === 'q') && VALUE[first.type] > VALUE[second.type]) themes.add('skewer')
    }
  }

  // Discovered attack: another piece of ours now attacks a valuable target it did not attack before.
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== me || cell.square === to) continue
      if (!['b', 'r', 'q'].includes(cell.type)) continue
      const now = attackedBy(chess, cell.square).filter((s) => {
        const p = chess.get(s)!
        return p.type === 'k' || VALUE[p.type] > VALUE[cell.type] || (p.type !== 'p' && !defended(chess, s, them))
      })
      const earlier = new Set(attackedBy(before, cell.square))
      if (now.some((s) => !earlier.has(s))) themes.add('discovered')
    }
  }

  return THEME_PRIORITY.filter((t) => themes.has(t))
}

/** The main theme of a move, or 'quiet'. */
export function mainTheme(fen: string, uci: string | null | undefined): TacticTheme | 'quiet' {
  return detectThemes(fen, uci)[0] ?? 'quiet'
}

const ERROR_CATEGORIES = new Set(['blunder', 'mistake', 'inaccuracy'])

/**
 * Themes of one classified move. `missed`: the motif of the best move the
 * player did not play; `allowed`: the motif of the opponent's best reply after
 * the played move. Both are null for non-errors and 'quiet' when no motif is
 * found, so a stored null always means "not computed yet".
 */
export function errorThemes(
  category: string,
  playedUci: string,
  fenBefore: string | undefined,
  bestBefore: string | null | undefined,
  fenAfter: string | undefined,
  bestAfter: string | null | undefined,
): { missed: TacticTheme | 'quiet' | null; allowed: TacticTheme | 'quiet' | null } {
  if (!ERROR_CATEGORIES.has(category)) return { missed: null, allowed: null }
  return {
    missed: fenBefore && bestBefore && bestBefore !== playedUci ? mainTheme(fenBefore, bestBefore) : 'quiet',
    allowed: fenAfter && bestAfter ? mainTheme(fenAfter, bestAfter) : 'quiet',
  }
}
