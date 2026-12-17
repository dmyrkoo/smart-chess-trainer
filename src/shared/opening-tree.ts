import type { OwnerColor } from './sct-types.ts'

/** One continuation played from a position in one of the player's games. */
export interface TreeRow {
  game_id: string
  uci: string
  san: string
  owner_color: OwnerColor
  /** PGN result tag: '1-0' | '0-1' | '1/2-1/2' | '*' */
  result: string
  /** move_classification.category of this move, if analysed. */
  category: string | null
  /** White-POV eval after the move, if analysed. */
  eval_after: number | null
}

export interface TreeMove {
  uci: string
  san: string
  games: number
  /** Results from the player's point of view. */
  wins: number
  draws: number
  losses: number
  /** Unfinished / unknown result. */
  unknown: number
  /** Player's score in finished games, 0..1 (null when none finished). */
  score: number | null
  /** Errors made with this move (only counted when it was the player's move). */
  blunders: number
  mistakes: number
  inaccuracies: number
  /** Mean White-POV eval after the move over analysed games. */
  avg_eval: number | null
}

export interface OpeningTree {
  /** Side whose games are shown. */
  color: OwnerColor
  /** Whether it is the player's move in this position. */
  my_turn: boolean
  games: number
  moves: TreeMove[]
}

function outcome(result: string, color: OwnerColor): 'win' | 'draw' | 'loss' | 'unknown' {
  if (result === '1/2-1/2') return 'draw'
  if (result === '1-0') return color === 'w' ? 'win' : 'loss'
  if (result === '0-1') return color === 'b' ? 'win' : 'loss'
  return 'unknown'
}

/**
 * Groups continuations of one position (matched by Zobrist key, so transpositions
 * merge) into a move list ordered by popularity. A game that passes the position
 * twice counts once per move.
 */
export function buildOpeningTree(rows: TreeRow[], color: OwnerColor, sideToMove: OwnerColor): OpeningTree {
  const myTurn = sideToMove === color
  const byMove = new Map<string, TreeMove & { seen: Set<string>; evalSum: number; evalN: number }>()
  const allGames = new Set<string>()

  for (const r of rows) {
    if (r.owner_color !== color) continue
    allGames.add(r.game_id)
    let m = byMove.get(r.uci)
    if (!m) {
      m = {
        uci: r.uci, san: r.san, games: 0, wins: 0, draws: 0, losses: 0, unknown: 0, score: null,
        blunders: 0, mistakes: 0, inaccuracies: 0, avg_eval: null, seen: new Set(), evalSum: 0, evalN: 0,
      }
      byMove.set(r.uci, m)
    }
    if (m.seen.has(r.game_id)) continue
    m.seen.add(r.game_id)
    m.games++
    const o = outcome(r.result, color)
    if (o === 'win') m.wins++
    else if (o === 'draw') m.draws++
    else if (o === 'loss') m.losses++
    else m.unknown++
    if (myTurn) {
      if (r.category === 'blunder') m.blunders++
      else if (r.category === 'mistake') m.mistakes++
      else if (r.category === 'inaccuracy') m.inaccuracies++
    }
    if (typeof r.eval_after === 'number') {
      m.evalSum += r.eval_after
      m.evalN++
    }
  }

  const moves: TreeMove[] = [...byMove.values()]
    .map(({ seen: _seen, evalSum, evalN, ...m }) => {
      const finished = m.wins + m.draws + m.losses
      return {
        ...m,
        score: finished ? (m.wins + m.draws / 2) / finished : null,
        avg_eval: evalN ? Math.round(evalSum / evalN) : null,
      }
    })
    .sort((a, b) => b.games - a.games || a.san.localeCompare(b.san))

  return { color, my_turn: myTurn, games: allGames.size, moves }
}
