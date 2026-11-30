import { Chess, type PieceSymbol, type Square } from 'chess.js'

export const DEMO_ADAPTER = true
export const HAS_LICHESS_EVAL = true

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
}

// ── Piece-Square Tables (from White's perspective, rank 8 down to rank 1) ──

const PAWN_PST = [
  0,  0,  0,  0,  0,  0,  0,  0,
 50, 50, 50, 50, 50, 50, 50, 50,
 10, 10, 20, 30, 30, 20, 10, 10,
  5,  5, 10, 25, 25, 10,  5,  5,
  0,  0,  0, 20, 20,  0,  0,  0,
  5, -5,-10,  0,  0,-10, -5,  5,
  5, 10, 10,-20,-20, 10, 10,  5,
  0,  0,  0,  0,  0,  0,  0,  0
]

const KNIGHT_PST = [
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 10, 15, 15, 10,  0,-30,
 -30,  5, 15, 20, 20, 15,  5,-30,
 -30,  0, 15, 20, 20, 15,  0,-30,
 -30,  5, 10, 15, 15, 10,  5,-30,
 -40,-20,  0,  5,  5,  0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50
]

const BISHOP_PST = [
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5, 10, 10,  5,  0,-10,
 -10,  5,  5, 10, 10,  5,  5,-10,
 -10,  0, 10, 10, 10, 10,  0,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  5,  0,  0,  0,  0,  5,-10,
 -20,-10,-10,-10,-10,-10,-10,-20
]

const ROOK_PST = [
  0,  0,  0,  0,  0,  0,  0,  0,
  5, 10, 10, 10, 10, 10, 10,  5,
 -5,  0,  0,  0,  0,  0,  0, -5,
 -5,  0,  0,  0,  0,  0,  0, -5,
 -5,  0,  0,  0,  0,  0,  0, -5,
 -5,  0,  0,  0,  0,  0,  0, -5,
 -5,  0,  0,  0,  0,  0,  0, -5,
  0,  0,  0,  5,  5,  0,  0,  0
]

const QUEEN_PST = [
 -20,-10,-10, -5, -5,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5,  5,  5,  5,  0,-10,
  -5,  0,  5,  5,  5,  5,  0, -5,
   0,  0,  5,  5,  5,  5,  0, -5,
 -10,  5,  5,  5,  5,  5,  0,-10,
 -10,  0,  5,  0,  0,  0,  0,-10,
 -20,-10,-10, -5, -5,-10,-10,-20
]

const KING_MID_PST = [
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  20, 20,  0,  0,  0,  0, 20, 20,
  20, 30, 10,  0,  0, 10, 30, 20
]

function getPstValue(type: PieceSymbol, square: Square, color: 'w' | 'b'): number {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  // Rank 7 is index 0..7 in table (top), Rank 0 is index 56..63 (bottom)
  const idx = color === 'w' ? (7 - rank) * 8 + file : rank * 8 + file
  switch (type) {
    case 'p': return PAWN_PST[idx]
    case 'n': return KNIGHT_PST[idx]
    case 'b': return BISHOP_PST[idx]
    case 'r': return ROOK_PST[idx]
    case 'q': return QUEEN_PST[idx]
    case 'k': return KING_MID_PST[idx]
    default: return 0
  }
}

export function evaluatePositionStatic(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -10000 : 10000
  }
  if (chess.isDraw()) {
    return 0
  }

  let totalScore = 0
  const board = chess.board()
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c]
      if (!piece) continue
      const val = PIECE_VALUES[piece.type] + getPstValue(piece.type, piece.square, piece.color)
      if (piece.color === 'w') {
        totalScore += val
      } else {
        totalScore -= val
      }
    }
  }
  return totalScore
}

export interface EvalResult {
  score_cp: number
  best_move: string | null
  depth: number
  source?: 'lichess' | 'stockfish' | 'minimax'
}

// ── Quiescence Search & Alpha-Beta Minimax ────────────────────────

function quiescence(chess: Chess, alpha: number, beta: number, maxDepth = 4): number {
  const standPat = evaluatePositionStatic(chess)
  const isWhite = chess.turn() === 'w'

  if (isWhite) {
    if (standPat >= beta) return beta
    if (standPat > alpha) alpha = standPat
  } else {
    if (standPat <= alpha) return alpha
    if (standPat < beta) beta = standPat
  }

  if (maxDepth <= 0 || chess.isGameOver()) return standPat

  // Search only captures to resolve tactical exchanges
  const captureMoves = chess.moves({ verbose: true }).filter((m) => m.captured)
  if (captureMoves.length === 0) return standPat

  // MVV-LVA order (Most Valuable Victim - Least Valuable Attacker)
  captureMoves.sort((a, b) => {
    const valA = (a.captured ? PIECE_VALUES[a.captured] : 0) - PIECE_VALUES[a.piece]
    const valB = (b.captured ? PIECE_VALUES[b.captured] : 0) - PIECE_VALUES[b.piece]
    return valB - valA
  })

  for (const m of captureMoves) {
    chess.move({ from: m.from, to: m.to, promotion: m.promotion })
    const score = quiescence(chess, alpha, beta, maxDepth - 1)
    chess.undo()

    if (isWhite) {
      if (score >= beta) return beta
      if (score > alpha) alpha = score
    } else {
      if (score <= alpha) return alpha
      if (score < beta) beta = score
    }
  }

  return isWhite ? alpha : beta
}

function minimaxAlphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
): { score: number; bestMoveUci: string | null } {
  if (chess.isCheckmate()) {
    return {
      score: chess.turn() === 'w' ? -10000 - depth * 10 : 10000 + depth * 10,
      bestMoveUci: null,
    }
  }
  if (chess.isDraw()) {
    return { score: 0, bestMoveUci: null }
  }
  if (depth === 0) {
    return { score: quiescence(chess, alpha, beta), bestMoveUci: null }
  }

  const moves = chess.moves({ verbose: true })
  if (moves.length === 0) {
    return { score: 0, bestMoveUci: null }
  }

  // Move ordering: captures and promotions first
  moves.sort((a, b) => {
    let scoreA = 0
    let scoreB = 0
    if (a.captured) scoreA += PIECE_VALUES[a.captured] * 10 - PIECE_VALUES[a.piece]
    if (a.promotion) scoreA += 800
    if (b.captured) scoreB += PIECE_VALUES[b.captured] * 10 - PIECE_VALUES[b.piece]
    if (b.promotion) scoreB += 800
    return scoreB - scoreA
  })

  const isWhite = chess.turn() === 'w'
  let bestScore = isWhite ? -Infinity : Infinity
  let bestMoveUci: string | null = null

  for (const m of moves) {
    chess.move({ from: m.from, to: m.to, promotion: m.promotion })
    const { score } = minimaxAlphaBeta(chess, depth - 1, alpha, beta)
    chess.undo()

    const uci = `${m.from}${m.to}${m.promotion || ''}`

    if (isWhite) {
      if (score > bestScore) {
        bestScore = score
        bestMoveUci = uci
      }
      if (bestScore > alpha) alpha = bestScore
      if (beta <= alpha) break
    } else {
      if (score < bestScore) {
        bestScore = score
        bestMoveUci = uci
      }
      if (bestScore < beta) beta = bestScore
      if (beta <= alpha) break
    }
  }

  return { score: bestScore, bestMoveUci }
}

/**
 * Synchronous tactical evaluation using Alpha-Beta Minimax and Quiescence Search.
 * Default depth is 1 for instant response, higher depth for deep tactical analysis.
 */
export function evaluatePosition(fen: string, depth = 1): EvalResult {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) {
    return {
      score_cp: chess.turn() === 'w' ? -10000 : 10000,
      best_move: null,
      depth,
      source: 'minimax',
    }
  }
  if (chess.isDraw()) {
    return {
      score_cp: 0,
      best_move: null,
      depth,
      source: 'minimax',
    }
  }

  const res = minimaxAlphaBeta(chess, depth, -Infinity, Infinity)
  return {
    score_cp: res.score,
    best_move: res.bestMoveUci,
    depth,
    source: 'minimax',
  }
}

export function evaluatePositionDeep(fen: string, depth = 3): EvalResult {
  return evaluatePosition(fen, depth)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Calls Lichess Cloud Evaluation API with timeout and bounded retries.
 * Returns null if not in cloud cache or if every attempt fails.
 */
export async function fetchLichessCloudEval(
  fen: string,
  timeoutMs = 2000,
  retries = 0,
): Promise<EvalResult | null> {
  try {
    let res: Response | null = null
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)

      // eslint-disable-next-line no-await-in-loop
      res = await fetch(
        `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=1`,
        {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        },
      )
      clearTimeout(timer)

      if (res.ok) break
      // Retry only transient failures; a 404 means "not in cloud cache".
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        // eslint-disable-next-line no-await-in-loop
        await sleep(150 * (attempt + 1))
        continue
      }
      return null
    }

    if (!res || !res.ok) return null
    const data = (await res.json()) as {
      depth?: number
      pvs?: Array<{
        moves?: string
        cp?: number
        mate?: number
      }>
    }

    if (!data.pvs || data.pvs.length === 0) return null
    const primaryPv = data.pvs[0]

    let score_cp = 0
    if (primaryPv.mate !== undefined && primaryPv.mate !== null) {
      score_cp = primaryPv.mate > 0 ? 10000 - primaryPv.mate * 100 : -10000 - primaryPv.mate * 100
    } else if (primaryPv.cp !== undefined && primaryPv.cp !== null) {
      score_cp = primaryPv.cp
    }

    const movesStr = primaryPv.moves?.trim() || ''
    const bestMove = movesStr.split(/\s+/)[0] || null

    return {
      score_cp,
      best_move: bestMove,
      depth: data.depth || 50,
      source: 'lichess',
    }
  } catch {
    return null
  }
}

/**
 * Calls an external Stockfish HTTP/UCI service when configured via STOCKFISH_URL.
 * Supports common Stockfish REST payloads (bestmove/best_move, cp/evaluation/score_cp, mate, depth).
 */
export async function fetchStockfishEval(
  fen: string,
  stockfishUrl: string,
  timeoutMs = 2500,
): Promise<EvalResult | null> {
  if (!stockfishUrl) return null
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const separator = stockfishUrl.includes('?') ? '&' : '?'
    const res = await fetch(
      `${stockfishUrl}${separator}fen=${encodeURIComponent(fen)}&depth=12`,
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      },
    )
    clearTimeout(timer)
    if (!res.ok) return null

    const data = (await res.json()) as {
      best_move?: string
      bestmove?: string
      score_cp?: number
      cp?: number
      evaluation?: number
      mate?: number | null
      depth?: number
    }

    const rawMove = (data.best_move || data.bestmove || '').trim()
    const bestMoveMatch = rawMove.match(/([a-h][1-8][a-h][1-8][qrbn]?)/)
    const best_move = bestMoveMatch ? bestMoveMatch[1] : null

    let score_cp = 0
    if (typeof data.mate === 'number') {
      score_cp = data.mate > 0 ? 10000 - data.mate * 100 : -10000 - data.mate * 100
    } else if (typeof data.score_cp === 'number') {
      score_cp = Math.round(data.score_cp)
    } else if (typeof data.cp === 'number') {
      score_cp = Math.round(data.cp)
    } else if (typeof data.evaluation === 'number') {
      score_cp = Math.round(data.evaluation * 100)
    } else if (!best_move) {
      return null
    }

    return {
      score_cp,
      best_move,
      depth: data.depth ?? 12,
      source: 'stockfish',
    }
  } catch {
    return null
  }
}

export const DEFAULT_STOCKFISH_URL = 'https://stockfish.online/api/s/v2.php'

/** A local UCI engine (e.g. Stockfish WASM inside the Worker) that the adapter can drive. */
export interface EngineLike {
  analyse(fen: string, depth: number, timeoutMs: number): Promise<EvalResult>
}

export const WASM_DEFAULT_DEPTH = 12

/**
 * Unified evaluation.
 * - mode 'live' (default): Lichess Cloud -> Stockfish HTTP/UCI (STOCKFISH_URL or default) -> alpha-beta Minimax.
 * - mode 'wasm' (opt-in, dev): local Stockfish WASM engine -> alpha-beta Minimax. No network.
 */
export async function evaluatePositionAsync(
  fen: string,
  fallbackDepth = 3,
  options: {
    timeoutMs?: number
    retries?: number
    stockfishUrl?: string
    mode?: 'live' | 'wasm'
    engine?: EngineLike | null
    engineDepth?: number
    engineTimeoutMs?: number
  } = {},
): Promise<EvalResult> {
  if (options.mode === 'wasm') {
    if (options.engine) {
      try {
        const res = await options.engine.analyse(
          fen,
          options.engineDepth ?? WASM_DEFAULT_DEPTH,
          options.engineTimeoutMs ?? 20000,
        )
        if (res.best_move || res.depth > 0) return res
      } catch {
        // Engine crashed or timed out: fall through to the deterministic minimax.
      }
    }
    return evaluatePosition(fen, fallbackDepth)
  }

  const cloud = await fetchLichessCloudEval(
    fen,
    options.timeoutMs ?? 1500,
    options.retries ?? 0,
  )
  if (cloud) return cloud

  const sfUrl = options.stockfishUrl ?? DEFAULT_STOCKFISH_URL
  if (sfUrl && sfUrl !== 'none') {
    const sf = await fetchStockfishEval(fen, sfUrl, options.timeoutMs ?? 2500)
    if (sf) return sf
  }

  return evaluatePosition(fen, fallbackDepth)
}
