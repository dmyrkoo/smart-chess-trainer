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
  source?: 'tablebase' | 'lichess' | 'chessdb' | 'stockfish' | 'minimax'
  /** Exact endgame result when the position is in the Syzygy tables. */
  tablebase?: TablebaseInfo
}

export type TablebaseCategory = 'win' | 'draw' | 'loss'

export interface TablebaseInfo {
  /** Result for the side to move (cursed wins / blessed losses are 50-move draws). */
  category: TablebaseCategory
  /** Distance to zeroing (plies), as reported by Syzygy. */
  dtz: number | null
  /** Distance to mate (plies), when known (up to 5–6 pieces). */
  dtm: number | null
}

// ── Quiescence Search & Alpha-Beta Minimax ────────────────────────

// Reserve ±10000 for a finished game. Report forced mates in moves from the root.
function mateScore(chess: Chess, ply: number): number {
  const value = 10000 - Math.ceil(ply / 2) * 100
  return chess.turn() === 'w' ? -value : value
}

function quiescence(chess: Chess, alpha: number, beta: number, ply: number, maxDepth = 4): number {
  const standPat = evaluatePositionStatic(chess)
  if (Math.abs(standPat) === 10000 && chess.isCheckmate()) return mateScore(chess, ply)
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
    const score = quiescence(chess, alpha, beta, ply + 1, maxDepth - 1)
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
  ply = 0,
): { score: number; bestMoveUci: string | null } {
  if (chess.isCheckmate()) {
    return {
      score: mateScore(chess, ply),
      bestMoveUci: null,
    }
  }
  if (chess.isDraw()) {
    return { score: 0, bestMoveUci: null }
  }
  if (depth === 0) {
    return { score: quiescence(chess, alpha, beta, ply), bestMoveUci: null }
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
    const { score } = minimaxAlphaBeta(chess, depth - 1, alpha, beta, ply + 1)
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

/**
 * Null-window test: does the side to move in `fen` keep White's score on the
 * given side of `threshold`? Much cheaper than a full search because alpha-beta
 * cuts off as soon as the answer is known. `atLeast` asks "score >= threshold".
 */
export function scoreBeyond(fen: string, depth: number, threshold: number, atLeast: boolean): boolean {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) {
    const score = chess.turn() === 'w' ? -10000 : 10000
    return atLeast ? score >= threshold : score <= threshold
  }
  if (chess.isDraw()) return atLeast ? 0 >= threshold : 0 <= threshold
  const { score } = atLeast
    ? minimaxAlphaBeta(chess, depth, threshold - 1, threshold)
    : minimaxAlphaBeta(chess, depth, threshold, threshold + 1)
  return atLeast ? score >= threshold : score <= threshold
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
      try {
        // eslint-disable-next-line no-await-in-loop
        res = await fetch(
          `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=1`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          },
        )
      } catch {
        // Dropped connection or timeout: retry while attempts remain.
        res = null
      } finally {
        clearTimeout(timer)
      }

      if (res?.ok) break
      // A 404 means "not in cloud cache" — retrying cannot help.
      if (res && res.status !== 429 && res.status < 500) return null
      if (attempt < retries) {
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

// ── Syzygy endgame tablebases (tablebase.lichess.org) ─────────────

export const TABLEBASE_URL = 'https://tablebase.lichess.org/standard'
export const TABLEBASE_MAX_PIECES = 7

/** Syzygy covers up to 7 pieces (kings included) and positions without castling rights. */
export function isTablebasePosition(fen: string): boolean {
  const [board = '', , castling = '-'] = fen.trim().split(/\s+/)
  const pieces = (board.match(/[pnbrqkPNBRQK]/g) || []).length
  return pieces <= TABLEBASE_MAX_PIECES && castling === '-'
}

/** SCT scale: mates within 10 moves keep the mate encoding, longer wins are a flat ±8000. */
function tablebaseCp(category: TablebaseCategory, dtm: number | null): number {
  if (category === 'draw') return 0
  const sign = category === 'win' ? 1 : -1
  if (dtm !== null) {
    const moves = Math.max(1, Math.ceil(Math.abs(dtm) / 2))
    if (moves <= 10) return sign * (10000 - moves * 100)
  }
  return sign * 8000
}

/**
 * Exact result from the Syzygy tables. Returns null for positions outside the
 * tables, unknown categories and network errors (the caller falls back to the
 * cloud evals). Scores are converted to White's point of view.
 */
export async function fetchTablebaseEval(
  fen: string,
  timeoutMs = 2000,
  retries = 0,
): Promise<EvalResult | null> {
  if (!isTablebasePosition(fen)) return null
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res: Response | null = null
    try {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(`${TABLEBASE_URL}?fen=${encodeURIComponent(fen)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'SmartChessTrainer/1.0 (+coursework project)' },
      })
    } catch {
      res = null
    } finally {
      clearTimeout(timer)
    }
    if (res?.ok) {
      let data: { category?: string; dtz?: number | null; dtm?: number | null; checkmate?: boolean; stalemate?: boolean; moves?: Array<{ uci?: string }> }
      try {
        // eslint-disable-next-line no-await-in-loop
        data = await res.json()
      } catch {
        return null
      }
      const raw = data.category ?? ''
      const category: TablebaseCategory | null =
        raw === 'win' ? 'win'
          : raw === 'loss' ? 'loss'
            : raw === 'draw' || raw === 'cursed-win' || raw === 'blessed-loss' ? 'draw'
              : null
      // Terminal positions have no moves; minimax already scores mate/stalemate.
      if (!category || data.checkmate || data.stalemate || !data.moves?.length) return null
      const dtm = typeof data.dtm === 'number' ? data.dtm : null
      const cp = tablebaseCp(category, dtm)
      return {
        score_cp: sideToMove(fen) === 'w' ? cp : 0 - cp, // 0 - x avoids -0 for draws
        best_move: data.moves[0].uci ?? null,
        depth: 0,
        source: 'tablebase',
        tablebase: { category, dtz: typeof data.dtz === 'number' ? data.dtz : null, dtm },
      }
    }
    if (res && res.status !== 429 && res.status < 500) return null
    if (attempt < retries) {
      // eslint-disable-next-line no-await-in-loop
      await sleep(150 * (attempt + 1))
    }
  }
  return null
}

// ── chessdb.cn (Chess Cloud Database) ─────────────────────────────

export const CHESSDB_URL = 'https://www.chessdb.cn/cdb.php'

/**
 * chessdb.cn scores are from the side to move: |s| >= 29000 is a mate
 * (30000 − plies), |s| >= 20000 an endgame-tablebase win without a distance.
 * Returns White-POV centipawns in SCT's scale (mate = ±(10000 − moves·100)).
 */
export function chessdbScoreToCp(score: number, sideToMove: 'w' | 'b'): number {
  const abs = Math.abs(score)
  let cp: number
  if (abs >= 29000) {
    const moves = Math.max(1, Math.ceil((30000 - abs) / 2))
    cp = Math.sign(score) * (10000 - moves * 100)
  } else if (abs >= 20000) {
    // Tablebase win: decisive but distance unknown — keep it below the mate band.
    cp = Math.sign(score) * 8000
  } else {
    cp = score
  }
  return sideToMove === 'w' ? cp : 0 - cp
}

const sideToMove = (fen: string): 'w' | 'b' => (fen.split(' ')[1] === 'b' ? 'b' : 'w')

async function fetchChessdb(params: string, timeoutMs: number, retries: number): Promise<unknown | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res: Response | null = null
    try {
      // eslint-disable-next-line no-await-in-loop
      res = await fetch(`${CHESSDB_URL}?${params}&json=1`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
    } catch {
      res = null
    } finally {
      clearTimeout(timer)
    }
    if (res?.ok) {
      try {
        // eslint-disable-next-line no-await-in-loop
        return await res.json()
      } catch {
        return null
      }
    }
    if (res && res.status !== 429 && res.status < 500) return null
    if (attempt < retries) {
      // eslint-disable-next-line no-await-in-loop
      await sleep(150 * (attempt + 1))
    }
  }
  return null
}

/**
 * Best line from chessdb.cn (`action=querypv`). Returns null for positions the
 * database does not know (`status: "unknown"`), terminal positions and errors.
 */
export async function fetchChessdbEval(
  fen: string,
  timeoutMs = 2000,
  retries = 0,
): Promise<EvalResult | null> {
  const data = (await fetchChessdb(
    `action=querypv&board=${encodeURIComponent(fen)}`,
    timeoutMs,
    retries,
  )) as { status?: string; score?: number; depth?: number; pv?: string[] } | null
  if (!data || data.status !== 'ok' || typeof data.score !== 'number') return null
  return {
    score_cp: chessdbScoreToCp(data.score, sideToMove(fen)),
    best_move: data.pv?.[0] ?? null,
    depth: data.depth ?? 0,
    source: 'chessdb',
  }
}

export interface CloudMove {
  uci: string
  san: string
  /** White-POV centipawns. */
  score_cp: number
  /** chessdb.cn quality mark: '!', '!?', '?' or '' */
  note: string
  /** Win rate for the side to move, percent (when chessdb.cn reports it). */
  winrate: number | null
}

/** All known moves of a position with scores (`action=queryall`), best first. */
export async function fetchChessdbMoves(
  fen: string,
  timeoutMs = 2500,
  retries = 0,
): Promise<CloudMove[] | null> {
  const data = (await fetchChessdb(
    `action=queryall&board=${encodeURIComponent(fen)}`,
    timeoutMs,
    retries,
  )) as {
    status?: string
    moves?: Array<{ uci?: string; san?: string; score?: number | string; note?: string; winrate?: string }>
  } | null
  if (!data) return null
  if (data.status !== 'ok') return data.status === 'unknown' ? [] : null
  const stm = sideToMove(fen)
  return (data.moves ?? [])
    .filter((m) => m.uci && m.san && typeof m.score === 'number')
    .map((m) => ({
      uci: m.uci!,
      san: m.san!,
      score_cp: chessdbScoreToCp(m.score as number, stm),
      note: (m.note ?? '').split(' ')[0].replace(/[^!?]/g, ''),
      winrate: m.winrate !== undefined && Number.isFinite(Number(m.winrate)) ? Number(m.winrate) : null,
    }))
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

/** Cloud evals (Lichess, chessdb.cn): up to 3 attempts on a dropped connection, timeout, 429 or 5xx. */
export const LICHESS_RETRIES = 2

export const DEFAULT_STOCKFISH_URL = 'https://stockfish.online/api/s/v2.php'

/** A local UCI engine (e.g. Stockfish WASM inside the Worker) that the adapter can drive. */
export interface EngineLike {
  analyse(fen: string, depth: number, timeoutMs: number): Promise<EvalResult>
}

export const WASM_DEFAULT_DEPTH = 12

/**
 * Unified evaluation.
 * - mode 'live' (default): Syzygy tablebase (≤ 7 pieces) -> Lichess Cloud -> chessdb.cn -> Stockfish HTTP/UCI (STOCKFISH_URL or default) -> alpha-beta Minimax.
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
    /** Ask the Syzygy tablebase first for ≤ 7-piece positions (default true). */
    tablebase?: boolean
    /** Query chessdb.cn after Lichess (default true). */
    chessdb?: boolean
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

  if (options.tablebase !== false && isTablebasePosition(fen)) {
    const tb = await fetchTablebaseEval(fen, options.timeoutMs ?? 1500, options.retries ?? LICHESS_RETRIES)
    if (tb) return tb
  }

  const cloud = await fetchLichessCloudEval(
    fen,
    options.timeoutMs ?? 1500,
    options.retries ?? LICHESS_RETRIES,
  )
  if (cloud) return cloud

  if (options.chessdb !== false) {
    const cdb = await fetchChessdbEval(fen, options.timeoutMs ?? 1500, options.retries ?? LICHESS_RETRIES)
    if (cdb) return cdb
  }

  const sfUrl = options.stockfishUrl ?? DEFAULT_STOCKFISH_URL
  if (sfUrl && sfUrl !== 'none') {
    const sf = await fetchStockfishEval(fen, sfUrl, options.timeoutMs ?? 2500)
    if (sf) return sf
  }

  return evaluatePosition(fen, fallbackDepth)
}
