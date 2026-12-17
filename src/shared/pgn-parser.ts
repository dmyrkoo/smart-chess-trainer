/**
 * Multi-PGN parser and utilities for importing chess games, books, and studies.
 */

export interface ParsedGameSummary {
  event: string
  site: string
  date: string
  round: string
  white: string
  black: string
  result: string
  whiteElo?: string
  blackElo?: string
  eco?: string
  pgn: string
}

/**
 * Splits a PGN string containing one or multiple games into an array of individual PGN strings.
 */
export function splitMultiPgn(content: string): string[] {
  if (!content || !content.trim()) return []

  // Normalize line breaks
  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()

  const games: string[] = []
  const lines = normalized.split('\n')

  let currentGameLines: string[] = []
  let hasMoves = false
  // A {...} comment may span lines; a "[Tag]" line inside it is comment text, not a header.
  let inComment = false

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    // Detect tag pair: [TagName "Value"]
    const isTag = !inComment && /^\[\s*([A-Za-z0-9_]+)\s+"(.*)"\s*\]$/.test(trimmed)
    if (!isTag) {
      for (const ch of trimmed) {
        if (ch === '{') inComment = true
        else if (ch === '}') inComment = false
      }
    }

    if (isTag) {
      // If we already encountered moves in the previous game and now encounter a new header block
      if (hasMoves) {
        const gameText = currentGameLines.join('\n').trim()
        if (gameText) games.push(gameText)
        currentGameLines = []
        hasMoves = false
      }
      currentGameLines.push(line)
    } else if (trimmed === '') {
      if (currentGameLines.length > 0) {
        currentGameLines.push(line)
      }
    } else {
      // Move text line
      hasMoves = true
      currentGameLines.push(line)

      // Check if this line ends with a game result termination
      if (/(?:1-0|0-1|1\/2-1\/2|\*)\s*$/.test(trimmed)) {
        // Look ahead: if the next non-empty line starts with a tag `[`, finalize this game
        let nextHasTag = false
        for (let j = i + 1; j < lines.length; j++) {
          const nextTrimmed = lines[j].trim()
          if (nextTrimmed === '') continue
          if (/^\[\s*[A-Za-z0-9_]+\s+"/.test(nextTrimmed)) {
            nextHasTag = true
          }
          break
        }

        if (nextHasTag) {
          const gameText = currentGameLines.join('\n').trim()
          if (gameText) games.push(gameText)
          currentGameLines = []
          hasMoves = false
        }
      }
    }
  }

  // Push remaining game if any
  if (currentGameLines.length > 0) {
    const gameText = currentGameLines.join('\n').trim()
    if (gameText) games.push(gameText)
  }

  // Fallback: if no games detected via tags but there's text with moves
  if (games.length === 0 && normalized.length > 0) {
    games.push(normalized)
  }

  return games
}

/**
 * Extracts standard PGN tag pairs into a metadata object.
 */
export function parsePgnHeaders(pgn: string): ParsedGameSummary {
  const headers: Record<string, string> = {}
  const tagRegex = /^\[\s*([A-Za-z0-9_]+)\s+"(.*)"\s*\]$/gm

  let match: RegExpExecArray | null
  while ((match = tagRegex.exec(pgn)) !== null) {
    // PGN escapes inside tag values: \" -> " and \\ -> \
    headers[match[1]] = match[2].replace(/\\(["\\])/g, '$1')
  }

  return {
    event: headers.Event || 'Казуальна партія',
    site: headers.Site || 'Lichess / Chess.com',
    date: headers.Date || new Date().toISOString().slice(0, 10),
    round: headers.Round || '?',
    white: headers.White || 'Білі',
    black: headers.Black || 'Чорні',
    result: headers.Result || '*',
    whiteElo: headers.WhiteElo,
    blackElo: headers.BlackElo,
    eco: headers.ECO,
    pgn,
  }
}
