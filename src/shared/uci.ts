import type { EvalResult } from './eval-adapter'

// Pure UCI protocol helpers shared by the browser Web Worker engine,
// the opt-in in-Worker WASM engine and the Node benchmark harness.

export interface UciInfo {
  depth: number
  seldepth?: number
  /** Centipawns from the side-to-move's point of view. */
  scoreCp?: number
  /** Mate in N moves from the side-to-move's point of view (negative = getting mated). */
  mate?: number
  pv: string[]
  multipv: number
}

export interface UciBestMove {
  best: string | null
  ponder?: string
}

const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export function isUciMove(move: string): boolean {
  return UCI_MOVE.test(move)
}

/**
 * Parses a UCI `info` line. Returns null for lines that are not usable
 * search results: non-info lines, lines without depth, bound (lower/upper)
 * scores, and secondary multipv lines.
 */
export function parseInfoLine(line: string): UciInfo | null {
  const tokens = line.trim().split(/\s+/)
  if (tokens[0] !== 'info') return null

  let depth: number | undefined
  let seldepth: number | undefined
  let scoreCp: number | undefined
  let mate: number | undefined
  let multipv = 1
  let pv: string[] = []

  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i]
    if (t === 'depth') depth = Number(tokens[++i])
    else if (t === 'seldepth') seldepth = Number(tokens[++i])
    else if (t === 'multipv') multipv = Number(tokens[++i])
    else if (t === 'lowerbound' || t === 'upperbound') return null
    else if (t === 'score') {
      const kind = tokens[++i]
      const value = Number(tokens[++i])
      if (!Number.isFinite(value)) return null
      if (kind === 'cp') scoreCp = value
      else if (kind === 'mate') mate = value
      else return null
    } else if (t === 'pv') {
      pv = tokens.slice(i + 1)
      break
    } else if (t === 'string') {
      return null
    }
  }

  if (depth === undefined || !Number.isFinite(depth)) return null
  if (multipv !== 1) return null
  if (pv.some((m) => !isUciMove(m))) return null

  const info: UciInfo = { depth, pv, multipv }
  if (seldepth !== undefined && Number.isFinite(seldepth)) info.seldepth = seldepth
  if (scoreCp !== undefined) info.scoreCp = scoreCp
  if (mate !== undefined) info.mate = mate
  return info
}

/** Parses `bestmove <move> [ponder <move>]`. `bestmove (none)` yields best = null. */
export function parseBestMove(line: string): UciBestMove | null {
  const tokens = line.trim().split(/\s+/)
  if (tokens[0] !== 'bestmove') return null
  const move = tokens[1]
  if (!move) return null
  const best = isUciMove(move) ? move : null
  const result: UciBestMove = { best }
  if (tokens[2] === 'ponder' && tokens[3] && isUciMove(tokens[3])) result.ponder = tokens[3]
  return result
}

/**
 * Maps the last usable `info` line plus `bestmove` to the shared EvalResult
 * shape. Scores are converted to White's point of view and mates use the
 * same convention as the Lichess/HTTP adapters: ±(10000 - |mate| * 100).
 */
export function toEvalResult(fen: string, info: UciInfo | null, best: UciBestMove | null): EvalResult {
  const blackToMove = fen.trim().split(/\s+/)[1] === 'b'
  const sign = blackToMove ? -1 : 1

  let score_cp = 0
  if (info?.mate !== undefined) {
    const whiteMate = info.mate * sign
    score_cp = whiteMate > 0 ? 10000 - whiteMate * 100 : -10000 - whiteMate * 100
  } else if (info?.scoreCp !== undefined) {
    score_cp = info.scoreCp * sign
  }

  const best_move = best?.best ?? info?.pv[0] ?? null
  return {
    score_cp,
    best_move,
    depth: info?.depth ?? 0,
    source: 'stockfish',
  }
}
