import { Hono } from 'hono'
import { Chess } from 'chess.js'
import type { Context } from '../types.ts'
import { hash, normalizeFen, zobristHash } from '../types.ts'
import { zobrist64 } from '../../shared/zobrist.ts'
import { evaluatePosition, evaluatePositionAsync } from '../../shared/eval-adapter.ts'
import { createEngineForRequest } from '../engine/index.ts'

export const positionsRouter = new Hono<Context>()

positionsRouter.post('/api/positions/analyze', async (c) => {
  let body: { fen?: string }
  try {
    body = await c.req.json()
  } catch {
    return c.json(
      { error: 'Некоректний JSON у запиті.', field: 'body', reason: 'invalid_json' },
      400,
    )
  }

  if (!body || typeof body !== 'object') {
    return c.json({ error: 'Некоректний JSON у запиті.', field: 'body', reason: 'invalid_json' }, 400)
  }
  if (body.fen !== undefined && typeof body.fen !== 'string') {
    return c.json({ error: 'FEN-запис має бути рядком.', field: 'fen', reason: 'invalid_fen_type' }, 400)
  }
  const rawFen = body.fen?.trim()
  if (!rawFen) {
    return c.json(
      { error: 'FEN рядок не може бути порожнім.', field: 'fen', reason: 'empty_fen' },
      400,
    )
  }

  if (rawFen.length > 255) {
    return c.json(
      {
        error: 'Довжина FEN не повинна перевищувати 255 символів.',
        field: 'fen',
        reason: 'max_length_exceeded',
      },
      400,
    )
  }

  try {
    new Chess(rawFen)
  } catch (err) {
    return c.json(
      {
        error: 'Некоректний FEN запис.',
        field: 'fen',
        reason: (err as Error).message || 'invalid_fen',
      },
      400,
    )
  }

  const fenNorm = normalizeFen(rawFen)

  const cached = await c.env.DB.prepare(
    'SELECT eval_cp, best_move, depth, status, source FROM position_eval WHERE fen_norm = ?',
  )
    .bind(fenNorm)
    .first<{
      eval_cp: number | null
      best_move: string | null
      depth: number | null
      status: string
      source: string | null
    }>()

  if (cached && cached.status === 'evaluated' && cached.eval_cp !== null) {
    return c.json({
      fen: rawFen,
      score_cp: cached.eval_cp,
      best_move: cached.best_move,
      depth: cached.depth || 1,
      cached: true,
      source: cached.source ?? undefined,
    })
  }

  // Static mode (tests): synchronous minimax, no network. Live: Lichess + fallback.
  const evalRes =
    c.env.EVAL_MODE === 'static'
      ? evaluatePosition(rawFen, 1)
      : c.env.EVAL_MODE === 'wasm'
        ? await evaluatePositionAsync(rawFen, 3, { mode: 'wasm', engine: await createEngineForRequest('wasm') })
        : await evaluatePositionAsync(rawFen, 3, { stockfishUrl: c.env.STOCKFISH_URL })
  const posId = 'pos_' + (await hash(fenNorm)).slice(0, 32)
  const now = Date.now()

  await c.env.DB.prepare(`
    INSERT INTO position_eval (position_id, fen_norm, zobrist_hash, zobrist64, eval_cp, best_move, depth, source, status, evaluated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'evaluated', ?)
    ON CONFLICT(fen_norm) DO UPDATE SET
      eval_cp = excluded.eval_cp,
      best_move = excluded.best_move,
      depth = excluded.depth,
      source = excluded.source,
      status = 'evaluated',
      evaluated_at = excluded.evaluated_at
  `)
    .bind(
      posId,
      fenNorm,
      zobristHash(fenNorm),
      zobrist64(fenNorm),
      evalRes.score_cp,
      evalRes.best_move,
      evalRes.depth,
      evalRes.source ?? null,
      now,
    )
    .run()

  return c.json({
    fen: rawFen,
    score_cp: evalRes.score_cp,
    best_move: evalRes.best_move,
    depth: evalRes.depth,
    cached: false,
    source: evalRes.source,
    tablebase: evalRes.tablebase,
  })
})
