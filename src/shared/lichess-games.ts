import { Chess } from 'chess.js'
import { zobrist64 } from './zobrist.ts'
import { detectEcoOpening } from './eco.ts'
import { splitMultiPgn } from './pgn-parser.ts'
import type { OwnerColor } from './sct-types.ts'

export const LICHESS_GAMES_URL = 'https://lichess.org/api/games/user'
/** Lichess rejects requests without a real User-Agent; no personal data is sent. */
export const SCT_USER_AGENT = 'SmartChessTrainer/1.0 (+coursework project)'

const USERNAME = /^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/

export function isLichessUsername(name: string): boolean {
  return USERNAME.test(name)
}

export type LichessFetchError = 'not_found' | 'rate_limited' | 'unreachable'

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Public games of a Lichess user as multi-game PGN, newest first
 * (`GET /api/games/user/{username}`, anonymous). `color` keeps only the games
 * the user played with that colour. Retries dropped connections and 5xx up to
 * 3 attempts; 404 and 429 are returned to the caller as errors.
 */
export async function fetchLichessUserGames(
  username: string,
  options: { max?: number; color?: OwnerColor; timeoutMs?: number; retries?: number } = {},
): Promise<{ pgn: string } | { error: LichessFetchError }> {
  const params = new URLSearchParams({
    max: String(Math.max(1, Math.min(200, options.max ?? 50))),
    moves: 'true',
    tags: 'true',
    // Clocks feed the time-trouble stats, the ECO tag the opening stats.
    clocks: 'true',
    evals: 'false',
    opening: 'true',
  })
  if (options.color) params.set('color', options.color === 'w' ? 'white' : 'black')
  const url = `${LICHESS_GAMES_URL}/${encodeURIComponent(username)}?${params}`
  const retries = options.retries ?? 2

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15000)
    try {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/x-chess-pgn', 'User-Agent': SCT_USER_AGENT },
      })
      if (res.ok) {
        // eslint-disable-next-line no-await-in-loop
        return { pgn: await res.text() }
      }
      if (res.status === 404) return { error: 'not_found' }
      if (res.status === 429) return { error: 'rate_limited' }
    } catch {
      // Dropped connection or timeout: retry below.
    } finally {
      clearTimeout(timer)
    }
    // eslint-disable-next-line no-await-in-loop
    if (attempt < retries) await sleep(300 * (attempt + 1))
  }
  return { error: 'unreachable' }
}

const header = (pgn: string, tag: string) => pgn.match(new RegExp(`\\[${tag}\\s+"([^"]*)"\\]`))?.[1] ?? ''

/** Which colour `username` played in a PGN, by the White/Black tags (case-insensitive). */
export function colorOf(pgn: string, username: string): OwnerColor | null {
  const u = username.toLowerCase()
  if (header(pgn, 'White').toLowerCase() === u) return 'w'
  if (header(pgn, 'Black').toLowerCase() === u) return 'b'
  return null
}

/** Standard-chess games only: Lichess also exports Chess960, Crazyhouse, etc. */
export function isStandardGame(pgn: string): boolean {
  const variant = header(pgn, 'Variant')
  return (!variant || variant === 'Standard') && !header(pgn, 'FEN')
}

// ── Opponent scouting (chessstalker-style) ────────────────────────

export interface ScoutPly {
  /** Zobrist key of the position before the move. */
  key: string
  uci: string
  san: string
}

export interface ScoutGame {
  color: OwnerColor
  result: string
  plies: ScoutPly[]
  eco: { code: string; name: string } | null
}

export const SCOUT_PLIES = 30

/** Replays the opening of each game the user played; positions get Zobrist keys. */
export function parseScoutGames(multiPgn: string, username: string): ScoutGame[] {
  const games: ScoutGame[] = []
  for (const pgn of splitMultiPgn(multiPgn)) {
    const color = colorOf(pgn, username)
    if (!color || !isStandardGame(pgn)) continue
    const chess = new Chess()
    try {
      chess.loadPgn(pgn)
    } catch {
      continue
    }
    const history = chess.history({ verbose: true }).slice(0, SCOUT_PLIES)
    if (!history.length) continue
    const eco = detectEcoOpening(history.map((m) => m.san))
    games.push({
      color,
      result: header(pgn, 'Result') || '*',
      eco: eco ? { code: eco.code, name: eco.name } : null,
      plies: history.map((m) => ({
        key: zobrist64(m.before),
        uci: `${m.from}${m.to}${m.promotion ?? ''}`,
        san: m.san,
      })),
    })
  }
  return games
}

export interface ScoutOpening {
  eco: string
  name: string
  games: number
  /** The scouted player's score, 0..1 (null when no finished games). */
  score: number | null
}

const points = (result: string, color: OwnerColor): number | null => {
  if (result === '1/2-1/2') return 0.5
  if (result === '1-0') return color === 'w' ? 1 : 0
  if (result === '0-1') return color === 'b' ? 1 : 0
  return null
}

/** Openings the scouted player chooses with one colour, most frequent first. */
export function summarizeScoutOpenings(games: ScoutGame[], color: OwnerColor): ScoutOpening[] {
  const by = new Map<string, { eco: string; name: string; games: number; pts: number; finished: number }>()
  for (const g of games) {
    if (g.color !== color) continue
    const eco = g.eco ?? { code: '—', name: 'Інший дебют' }
    const key = `${eco.code}|${eco.name}`
    const s = by.get(key) ?? { eco: eco.code, name: eco.name, games: 0, pts: 0, finished: 0 }
    s.games++
    const p = points(g.result, color)
    if (p !== null) {
      s.pts += p
      s.finished++
    }
    by.set(key, s)
  }
  return [...by.values()]
    .map(({ pts, finished, ...s }) => ({ ...s, score: finished ? pts / finished : null }))
    .sort((a, b) => b.games - a.games || a.eco.localeCompare(b.eco))
}
