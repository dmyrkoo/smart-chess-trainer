import { Chess } from 'chess.js'
import type { MoveCategory } from './sct-types'

export interface ExportMove {
  half_move: number
  san: string
  category?: MoveCategory | null
  eval_cp?: number | null
  best_move?: string | null
  /** Normalized FEN (no move counters) of the position before the move. */
  fen_before?: string | null
}

const NAG_SUFFIX: Partial<Record<MoveCategory, string>> = {
  blunder: '??',
  mistake: '?',
  inaccuracy: '?!',
}

const CATEGORY_UA: Partial<Record<MoveCategory, string>> = {
  blunder: 'Зівок',
  mistake: 'Помилка',
  inaccuracy: 'Неточність',
}

/** Lichess-compatible eval string: pawns with 2 decimals, or `#N` / `#-N` for mates (White POV). */
export function formatEval(cp: number): string {
  if (Math.abs(cp) >= 9000) {
    const n = Math.max(1, Math.round((10000 - Math.abs(cp)) / 100))
    return cp > 0 ? `#${n}` : `#-${n}`
  }
  return (cp / 100).toFixed(2)
}

function uciToSan(fenBefore: string | null | undefined, uci: string | null | undefined): string | null {
  if (!fenBefore || !uci || uci.length < 4) return null
  try {
    const chess = new Chess(fenBefore.split(' ').length >= 6 ? fenBefore : `${fenBefore} 0 1`)
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return null
  }
}

function escapeComment(text: string): string {
  return text.replace(/[{}]/g, '')
}

/**
 * Builds an annotated PGN: NAG-style suffixes (?? ? ?!) on classified errors,
 * `[%eval]` after every evaluated move and a Ukrainian comment with the better
 * move. Headers are copied from the source PGN; `Annotator` is added.
 */
export function buildAnnotatedPgn(sourcePgn: string, moves: ExportMove[]): string {
  const headers: Record<string, string> = {}
  try {
    const source = new Chess()
    source.loadPgn(sourcePgn)
    Object.assign(headers, source.getHeaders())
  } catch {
    // Keep going with minimal headers for malformed sources.
  }
  for (const [key, fallback] of [['Event', '?'], ['Site', '?'], ['Date', '????.??.??'], ['White', '?'], ['Black', '?'], ['Result', '*']] as const) {
    if (!headers[key]) headers[key] = fallback
  }
  headers.Annotator = 'Smart Chess Trainer'

  const tokens: string[] = []
  moves.forEach((m, i) => {
    const white = m.half_move % 2 === 1
    const number = Math.ceil(m.half_move / 2)
    if (white) tokens.push(`${number}.`)
    else if (i === 0) tokens.push(`${number}...`)

    const suffix = m.category ? NAG_SUFFIX[m.category] ?? '' : ''
    tokens.push(m.san + suffix)

    const parts: string[] = []
    if (m.category && CATEGORY_UA[m.category]) {
      const better = uciToSan(m.fen_before, m.best_move)
      parts.push(better && better !== m.san ? `${CATEGORY_UA[m.category]}. Кращий хід: ${better}.` : `${CATEGORY_UA[m.category]}.`)
    }
    if (typeof m.eval_cp === 'number') parts.push(`[%eval ${formatEval(m.eval_cp)}]`)
    if (parts.length) tokens.push(`{ ${escapeComment(parts.join(' '))} }`)
  })
  tokens.push(headers.Result)

  const lines: string[] = []
  let line = ''
  for (const t of tokens) {
    if (line && line.length + 1 + t.length > 80) {
      lines.push(line)
      line = t
    } else {
      line = line ? `${line} ${t}` : t
    }
  }
  if (line) lines.push(line)

  const headerText = Object.entries(headers)
    .map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`)
    .join('\n')
  return `${headerText}\n\n${lines.join('\n')}\n`
}
