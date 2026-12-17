import { splitMultiPgn } from './pgn-parser.ts'
import { isStandardGame, SCT_USER_AGENT, type LichessFetchError } from './lichess-games.ts'

export const CHESSCOM_API = 'https://api.chess.com/pub/player'

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

type Fetched<T> = { ok: T } | { error: LichessFetchError }

async function getWithRetry<T>(url: string, parse: (res: Response) => Promise<T>, timeoutMs: number, retries: number): Promise<Fetched<T>> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': SCT_USER_AGENT } })
      if (res.ok) {
        // eslint-disable-next-line no-await-in-loop
        return { ok: await parse(res) }
      }
      if (res.status === 404 || res.status === 410) return { error: 'not_found' }
      if (res.status === 429) return { error: 'rate_limited' }
    } catch {
      // Dropped connection, timeout or bad JSON: retry below.
    } finally {
      clearTimeout(timer)
    }
    // eslint-disable-next-line no-await-in-loop
    if (attempt < retries) await sleep(300 * (attempt + 1))
  }
  return { error: 'unreachable' }
}

const tag = (pgn: string, name: string) => pgn.match(new RegExp(`\\[${name}\\s+"([^"]*)"\\]`))?.[1] ?? ''
const playedAt = (pgn: string) => `${tag(pgn, 'UTCDate') || tag(pgn, 'Date')} ${tag(pgn, 'UTCTime')}`

/**
 * Newest public games of a chess.com player as multi-game PGN, via the
 * Published-Data API: `/games/archives` lists monthly archives (oldest first),
 * each `/games/{YYYY}/{MM}/pgn` holds that month's games. Months are read from
 * the newest until `max` games are collected (at most 6 months per call).
 */
export async function fetchChessComUserGames(
  username: string,
  options: { max?: number; timeoutMs?: number; retries?: number; maxMonths?: number } = {},
): Promise<{ pgn: string } | { error: LichessFetchError }> {
  const max = Math.max(1, Math.min(200, options.max ?? 50))
  const timeoutMs = options.timeoutMs ?? 15000
  const retries = options.retries ?? 2
  const user = encodeURIComponent(username.toLowerCase())

  const archives = await getWithRetry(
    `${CHESSCOM_API}/${user}/games/archives`,
    async (res) => ((await res.json()) as { archives?: string[] }).archives ?? [],
    timeoutMs,
    retries,
  )
  if ('error' in archives) return archives

  const games: string[] = []
  const months = [...archives.ok].reverse().slice(0, options.maxMonths ?? 6)
  for (const url of months) {
    if (!/^https:\/\/api\.chess\.com\/pub\/player\/[^/]+\/games\/\d{4}\/\d{2}$/.test(url)) continue
    // eslint-disable-next-line no-await-in-loop
    const month = await getWithRetry(`${url}/pgn`, (res) => res.text(), timeoutMs, retries)
    if ('error' in month) {
      if (games.length) break // keep what we have rather than failing the whole import
      return month
    }
    games.push(...splitMultiPgn(month.ok).filter(isStandardGame))
    if (games.length >= max) break
  }
  games.sort((a, b) => playedAt(b).localeCompare(playedAt(a)))
  return { pgn: games.slice(0, max).join('\n\n') }
}
