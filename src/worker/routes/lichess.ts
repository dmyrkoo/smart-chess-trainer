import { Hono } from 'hono'
import { Chess } from 'chess.js'
import type { Context as HonoContext } from 'hono'
import type { Context } from '../types.ts'
import { normalizeFen } from '../types.ts'
import { checkRateLimit } from '../middleware/rate-limit.ts'
import { analyzeGame, createGame, scheduleAnalysis } from './games.ts'
import { splitMultiPgn } from '../../shared/pgn-parser.ts'
import { zobrist64 } from '../../shared/zobrist.ts'
import { buildOpeningTree, type TreeRow } from '../../shared/opening-tree.ts'
import {
  colorOf,
  fetchLichessUserGames,
  isLichessUsername,
  isStandardGame,
  parseScoutGames,
  summarizeScoutOpenings,
  type LichessFetchError,
  type ScoutGame,
} from '../../shared/lichess-games.ts'
import { fetchChessComUserGames } from '../../shared/chesscom-games.ts'
import type { OwnerColor } from '../../shared/sct-types.ts'

export const lichessRouter = new Hono<Context>()
type HonoCtx = HonoContext<Context>

const FETCH_ERRORS: Record<LichessFetchError, { status: 404 | 429 | 502; error: string }> = {
  not_found: { status: 404, error: 'Користувача Lichess не знайдено.' },
  rate_limited: { status: 429, error: 'Lichess тимчасово обмежив запити. Спробуйте за хвилину.' },
  unreachable: { status: 502, error: 'Lichess зараз недоступний. Спробуйте пізніше.' },
}

const badUsername = { error: 'Некоректне ім’я користувача Lichess.', field: 'username', reason: 'invalid_username' }

type AccountSource = 'lichess' | 'chesscom'

const SOURCE_LABEL: Record<AccountSource, string> = { lichess: 'Lichess', chesscom: 'Chess.com' }

/**
 * Imports the player's own public games from an online account. The colour of
 * every game comes from the White/Black tags; each new game goes through the
 * usual import + durable analysis pipeline.
 */
async function importAccountGames(c: HonoCtx, source: AccountSource) {
  const player = c.get('player')
  let body: { username?: string; max?: number }
  try {
    body = await c.req.json()
  } catch {
    return c.json({ error: 'Некоректний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }
  const username = (body.username ?? '').trim()
  if (!isLichessUsername(username)) {
    return c.json({ ...badUsername, error: `Некоректне ім’я користувача ${SOURCE_LABEL[source]}.` }, 400)
  }
  const max = Math.max(1, Math.min(50, Math.floor(Number(body.max) || 20)))

  const fetched = source === 'lichess'
    ? await fetchLichessUserGames(username, { max })
    : await fetchChessComUserGames(username, { max })
  if ('error' in fetched) {
    const e = FETCH_ERRORS[fetched.error]
    return c.json({ error: e.error.replace('Lichess', SOURCE_LABEL[source]), reason: fetched.error }, e.status)
  }

  let imported = 0
  let duplicates = 0
  let skipped = 0
  for (const pgn of splitMultiPgn(fetched.pgn)) {
    const color = colorOf(pgn, username)
    if (!color || !isStandardGame(pgn)) {
      skipped++
      continue
    }
    // eslint-disable-next-line no-await-in-loop
    const res = await createGame(c.env.DB, player.id, pgn, color)
    if (res.success && res.gameId) {
      imported++
      scheduleAnalysis(c, analyzeGame(c.env.DB, res.gameId, c.env.EVAL_MODE ?? 'live', c.env.STOCKFISH_URL))
    } else if (res.error === 'duplicate_pgn') {
      duplicates++
    } else {
      skipped++
    }
  }
  return c.json({ source, username, imported_count: imported, duplicates_count: duplicates, skipped_count: skipped })
}

// POST /api/lichess/import { username, max } and POST /api/chesscom/import { username, max }
lichessRouter.post('/api/lichess/import', (c) => importAccountGames(c, 'lichess'))
lichessRouter.post('/api/chesscom/import', (c) => importAccountGames(c, 'chesscom'))

// ── Opponent scouting ─────────────────────────────────────────────

const SCOUT_TTL_MS = 10 * 60_000
const SCOUT_CACHE_SIZE = 50
const scoutCache = new Map<string, { at: number; games: ScoutGame[] }>()

/** Test hook: drop cached opponent games. */
export function resetScoutCache() {
  scoutCache.clear()
}

// GET /api/scout/:username?color=w|b&fen= — what a Lichess player plays with a colour:
// opening summary plus a Zobrist-keyed move tree for the requested position.
lichessRouter.get('/api/scout/:username', async (c) => {
  const username = c.req.param('username').trim()
  if (!isLichessUsername(username)) return c.json(badUsername, 400)
  const color: OwnerColor = c.req.query('color') === 'b' ? 'b' : 'w'
  let fen: string
  try {
    fen = new Chess((c.req.query('fen') ?? '').trim() || undefined).fen()
  } catch {
    return c.json({ error: 'Некоректний FEN позиції.', field: 'fen', reason: 'invalid_fen' }, 400)
  }

  const cacheKey = `${username.toLowerCase()}|${color}`
  let entry = scoutCache.get(cacheKey)
  if (!entry || Date.now() - entry.at > SCOUT_TTL_MS) {
    const limit = checkRateLimit(`rl:${c.get('player').id}:scout`, { max: 10, windowMs: 60_000 })
    if (!limit.allowed) {
      c.header('Retry-After', String(Math.ceil(limit.retryAfterMs / 1000)))
      return c.json({ error: 'Забагато запитів. Спробуйте пізніше.', reason: 'rate_limit_exceeded' }, 429)
    }
    const fetched = await fetchLichessUserGames(username, { max: 100, color })
    if ('error' in fetched) {
      const e = FETCH_ERRORS[fetched.error]
      return c.json({ error: e.error, reason: fetched.error }, e.status)
    }
    entry = { at: Date.now(), games: parseScoutGames(fetched.pgn, username) }
    if (scoutCache.size >= SCOUT_CACHE_SIZE) scoutCache.delete(scoutCache.keys().next().value!)
    scoutCache.set(cacheKey, entry)
  }

  const key = zobrist64(normalizeFen(fen))
  const rows: TreeRow[] = []
  entry.games.forEach((g, i) => {
    if (g.color !== color) return
    for (const p of g.plies) {
      if (p.key === key) {
        rows.push({ game_id: String(i), uci: p.uci, san: p.san, owner_color: color, result: g.result, category: null, eval_after: null })
      }
    }
  })
  const sideToMove: OwnerColor = fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const all = entry.games.filter((g) => g.color === color)
  const finished = all.filter((g) => g.result !== '*')
  const pts = finished.reduce((s, g) => s + (g.result === '1/2-1/2' ? 0.5 : (g.result === '1-0') === (color === 'w') ? 1 : 0), 0)

  return c.json({
    username,
    color,
    fen,
    total_games: all.length,
    score: finished.length ? pts / finished.length : null,
    openings: summarizeScoutOpenings(entry.games, color).slice(0, 10),
    tree: buildOpeningTree(rows, color, sideToMove),
  })
})
