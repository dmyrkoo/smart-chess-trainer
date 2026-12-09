import { Chess } from 'chess.js'
import { splitMultiPgn } from './pgn-parser.ts'

export interface BookPuzzleCandidate {
  fen: string
  fen_norm: string
  correct_move: string
  solution_line: string
  title: string
  theme: string | null
  difficulty: number
}

export interface PuzzleBookParseResult {
  puzzles: BookPuzzleCandidate[]
  invalid: { index: number; reason: string }[]
}

const TAG_RE = /^\[\s*([A-Za-z0-9_]+)\s+"(.*)"\s*\]$/gm

function readHeaders(pgn: string): Record<string, string> {
  const headers: Record<string, string> = {}
  TAG_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TAG_RE.exec(pgn)) !== null) {
    headers[match[1]] = match[2]
  }
  return headers
}

function normalizeFenLocal(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

function clampDifficulty(value: number, solutionPlies: number): number {
  if (Number.isFinite(value) && value >= 1) {
    return Math.min(4, Math.max(1, Math.round(value)))
  }
  if (solutionPlies <= 1) return 1
  if (solutionPlies <= 3) return 2
  if (solutionPlies <= 5) return 3
  return 4
}

/**
 * Parse a PGN puzzle book.
 *
 * Accepted shapes:
 *   [Event "Mate in 1"]
 *   [SetUp "1"]
 *   [FEN "6k1/... w - - 0 1"]
 *   [Theme "back-rank"]
 *
 *   1. Ra8+
 *
 * The mainline is the solution; the first move is the graded answer. A
 * `[Solution "..."]` header is accepted when the mainline is empty.
 */
export function parsePuzzleBook(pgnText: string): PuzzleBookParseResult {
  const puzzles: BookPuzzleCandidate[] = []
  const invalid: { index: number; reason: string }[] = []

  const chunks = splitMultiPgn(pgnText)
  chunks.forEach((chunk, index) => {
    const headers = readHeaders(chunk)
    const fen = headers.FEN?.trim()

    if (!fen) {
      invalid.push({ index, reason: 'missing_fen' })
      return
    }

    let chess: Chess
    try {
      chess = new Chess(fen)
    } catch {
      invalid.push({ index, reason: 'invalid_fen' })
      return
    }

    if (chess.isGameOver()) {
      invalid.push({ index, reason: 'position_already_finished' })
      return
    }

    try {
      chess.loadPgn(chunk)
    } catch {
      invalid.push({ index, reason: 'invalid_moves' })
      return
    }

    let history = chess.history({ verbose: true })

    // Fallback: some books keep the solution only in a header.
    if (history.length === 0 && headers.Solution) {
      const solutionTokens = headers.Solution
        .replace(/\d+\.(\.\.)?/g, ' ')
        .split(/[\s,;]+/)
        .filter(Boolean)
      try {
        const replay = new Chess(fen)
        for (const token of solutionTokens) {
          if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token)) {
            replay.move({
              from: token.slice(0, 2) as never,
              to: token.slice(2, 4) as never,
              promotion: token[4] as never,
            })
          } else {
            replay.move(token)
          }
        }
        history = replay.history({ verbose: true })
      } catch {
        invalid.push({ index, reason: 'invalid_solution_header' })
        return
      }
    }

    if (history.length === 0) {
      invalid.push({ index, reason: 'empty_solution' })
      return
    }

    const solutionLine = history
      .slice(0, 20)
      .map((m) => `${m.from}${m.to}${m.promotion || ''}`)
      .join(' ')

    const difficultyRaw = Number(headers.Difficulty ?? headers.Level ?? '')
    puzzles.push({
      fen,
      fen_norm: normalizeFenLocal(fen),
      correct_move: solutionLine.split(' ')[0],
      solution_line: solutionLine,
      title: headers.Event || headers.Title || `Вправа ${index + 1}`,
      theme: headers.Theme || headers.ECO || headers.Opening || null,
      difficulty: clampDifficulty(difficultyRaw, history.length),
    })
  })

  return { puzzles, invalid }
}
