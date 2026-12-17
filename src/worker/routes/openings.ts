import { Hono } from 'hono'
import { Chess } from 'chess.js'
import type { Context } from '../types.ts'
import { normalizeFen } from '../types.ts'
import { checkRateLimit } from '../middleware/rate-limit.ts'
import { zobrist64 } from '../../shared/zobrist.ts'
import { buildOpeningTree, type TreeRow } from '../../shared/opening-tree.ts'
import { fetchChessdbMoves, type CloudMove } from '../../shared/eval-adapter.ts'
import { fetchMastersPosition, findNovelties, type MastersPosition } from '../../shared/masters.ts'
import type { OwnerColor } from '../../shared/sct-types.ts'

export const openingsRouter = new Hono<Context>()

const START_FEN = new Chess().fen()

/** Validates a FEN with chess.js; returns the normalized FEN or null. */
function parseFen(raw: string | undefined): string | null {
  const fen = (raw ?? '').trim() || START_FEN
  if (fen.length > 255) return null
  try {
    return new Chess(fen).fen()
  } catch {
    return null
  }
}

const badFen = { error: 'Некоректний FEN позиції.', field: 'fen', reason: 'invalid_fen' }

// GET /api/openings/tree?fen=&color=w|b — continuations from the player's own games.
// Positions are matched by the 64-bit Zobrist key, so transpositions merge.
openingsRouter.get('/api/openings/tree', async (c) => {
  const player = c.get('player')
  const fen = parseFen(c.req.query('fen'))
  if (!fen) return c.json(badFen, 400)
  const color: OwnerColor = c.req.query('color') === 'b' ? 'b' : 'w'
  const key = zobrist64(normalizeFen(fen))

  const { results } = await c.env.DB.prepare(`
    SELECT gm.game_id, gm.uci, gm.san, g.owner_color,
      CASE
        WHEN g.pgn LIKE '%[Result "1-0"]%' OR rtrim(g.pgn) LIKE '%1-0' THEN '1-0'
        WHEN g.pgn LIKE '%[Result "0-1"]%' OR rtrim(g.pgn) LIKE '%0-1' THEN '0-1'
        WHEN g.pgn LIKE '%[Result "1/2-1/2"]%' OR rtrim(g.pgn) LIKE '%1/2-1/2' THEN '1/2-1/2'
        ELSE '*'
      END AS result,
      mc.category,
      pa.eval_cp AS eval_after
    FROM position_eval pb
    JOIN game_move gm ON gm.position_before_id = pb.position_id
    JOIN game g ON g.id = gm.game_id
    LEFT JOIN move_classification mc ON mc.game_move_id = gm.id
    LEFT JOIN position_eval pa ON pa.position_id = gm.position_after_id
    WHERE pb.zobrist64 = ? AND g.owner_id = ? AND g.owner_color = ?
  `).bind(key, player.id, color).all<TreeRow>()

  const sideToMove: OwnerColor = fen.split(' ')[1] === 'b' ? 'b' : 'w'
  return c.json({ fen, zobrist: key, ...buildOpeningTree(results || [], color, sideToMove) })
})

// Per-isolate caches (opening positions repeat constantly).
const CACHE_SIZE = 500
const cloudCache = new Map<string, CloudMove[]>()
const mastersCache = new Map<string, MastersPosition>()

function remember<T>(cache: Map<string, T>, key: string, value: T) {
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!)
  cache.set(key, value)
}

type Lookup<T> = { ok: T } | { error: 'offline_mode' | 'unreachable' | 'rate_limit_exceeded'; retryAfterMs?: number }

/** chessdb.cn moves of a position: cached, at most 60 uncached lookups per player per minute. */
async function cloudMoves(env: Context['Bindings'], playerId: string, fen: string): Promise<Lookup<CloudMove[]>> {
  if (env.EVAL_MODE === 'static' || env.EVAL_MODE === 'wasm') return { error: 'offline_mode' }
  const key = normalizeFen(fen)
  const cached = cloudCache.get(key)
  if (cached) return { ok: cached }
  const limit = checkRateLimit(`rl:${playerId}:openings-cloud`, { max: 60, windowMs: 60_000 })
  if (!limit.allowed) return { error: 'rate_limit_exceeded', retryAfterMs: limit.retryAfterMs }
  const moves = await fetchChessdbMoves(fen, 2500, 2)
  if (!moves) return { error: 'unreachable' }
  remember(cloudCache, key, moves)
  return { ok: moves }
}

/** Lichess masters statistics of a position: cached, at most 30 uncached lookups per player per minute. */
async function mastersPosition(env: Context['Bindings'], playerId: string, fen: string): Promise<Lookup<MastersPosition>> {
  if (env.EVAL_MODE === 'static' || env.EVAL_MODE === 'wasm') return { error: 'offline_mode' }
  const key = normalizeFen(fen)
  const cached = mastersCache.get(key)
  if (cached) return { ok: cached }
  const limit = checkRateLimit(`rl:${playerId}:openings-masters`, { max: 30, windowMs: 60_000 })
  if (!limit.allowed) return { error: 'rate_limit_exceeded', retryAfterMs: limit.retryAfterMs }
  const pos = await fetchMastersPosition(fen)
  if (!pos) return { error: 'unreachable' }
  remember(mastersCache, key, pos)
  return { ok: pos }
}

/** Test hook: forget cached cloud and masters answers. */
export function resetOpeningCaches() {
  cloudCache.clear()
  mastersCache.clear()
}

const tooMany = { error: 'Забагато запитів. Спробуйте пізніше.', reason: 'rate_limit_exceeded' }

// GET /api/openings/cloud?fen= — all moves known to chessdb.cn for the position.
openingsRouter.get('/api/openings/cloud', async (c) => {
  const fen = parseFen(c.req.query('fen'))
  if (!fen) return c.json(badFen, 400)
  const res = await cloudMoves(c.env, c.get('player').id, fen)
  if ('ok' in res) return c.json({ available: true, source: 'chessdb.cn', moves: res.ok })
  if (res.error === 'rate_limit_exceeded') {
    c.header('Retry-After', String(Math.ceil((res.retryAfterMs ?? 60_000) / 1000)))
    return c.json({ ...tooMany, moves: [] }, 429)
  }
  return c.json({ available: false, reason: res.error, moves: [] })
})

// GET /api/openings/masters?fen= — what masters played here (Lichess masters DB) plus
// novelties: chessdb.cn-approved moves that masters rarely or never chose.
openingsRouter.get('/api/openings/masters', async (c) => {
  const fen = parseFen(c.req.query('fen'))
  if (!fen) return c.json(badFen, 400)
  const playerId = c.get('player').id
  const masters = await mastersPosition(c.env, playerId, fen)
  if (!('ok' in masters)) {
    if (masters.error === 'rate_limit_exceeded') {
      c.header('Retry-After', String(Math.ceil((masters.retryAfterMs ?? 60_000) / 1000)))
      return c.json(tooMany, 429)
    }
    return c.json({ available: false, reason: masters.error, total: 0, opening: null, moves: [], novelties: [] })
  }
  const cloud = await cloudMoves(c.env, playerId, fen)
  const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w'
  return c.json({
    available: true,
    source: 'explorer.lichess.org/masters',
    ...masters.ok,
    novelties: 'ok' in cloud ? findNovelties(cloud.ok, masters.ok, sideToMove) : [],
    novelties_available: 'ok' in cloud,
  })
})
