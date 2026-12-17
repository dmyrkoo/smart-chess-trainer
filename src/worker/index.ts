import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Context, Env, Player } from './types.ts'
import { hash, logDenial } from './types.ts'
import { initialize } from './db/schema.ts'
import { authFor, authMiddleware, authRouter } from './middleware/auth.ts'
import { checkRateLimit, resetRateLimits } from './middleware/rate-limit.ts'
import { gamesRouter, runAnalysis } from './routes/games.ts'
import { sweep } from './queue/analysis-queue.ts'
import { positionsRouter } from './routes/positions.ts'
import { openingsRouter } from './routes/openings.ts'
import { lichessRouter } from './routes/lichess.ts'
import { repertoireRouter } from './routes/repertoire.ts'
import { forYouRouter } from './routes/foryou.ts'
import { assignmentsRouter } from './routes/assignments.ts'
import { puzzlesRouter } from './routes/puzzles.ts'
import { trainerRouter } from './routes/trainer.ts'
import { adminRouter } from './routes/admin.ts'

const app = new Hono<Context>()

// 10 MB PGN limit + 64 KB JSON envelope margin (D-09 fix): the body limit is
// slightly above 10 MB so a PGN of exactly 10 MB is validated by the route
// (returning JSON 413), not rejected by the body parser with a 500/HTML error.
app.use(
  '/api/*',
  bodyLimit({
    maxSize: 10 * 1024 * 1024 + 64 * 1024,
    onError: (c) => c.json({ error: 'Запит занадто великий.' }, 413),
  }),
)

// Session and authentication middleware
app.use('/api/*', authMiddleware)

// Rate limiting for state-changing endpoints (P1-2).
// Limits: import = 10/min, analyze = 20/min, attempt = 60/min, demo = 5/min.
const RATE_LIMITS: Record<string, { max: number; windowMs: number }> = {
  '/api/games/import': { max: 10, windowMs: 60_000 },
  '/api/games/import-batch': { max: 10, windowMs: 60_000 },
  '/api/puzzles/import-book': { max: 10, windowMs: 60_000 },
  '/api/positions/analyze': { max: 20, windowMs: 60_000 },
  '/api/lichess/import': { max: 3, windowMs: 60_000 },
  '/api/chesscom/import': { max: 3, windowMs: 60_000 },
  '/api/repertoire': { max: 60, windowMs: 60_000 },
  '/api/demo/session': { max: 20, windowMs: 60_000 },
}
const ATTEMPT_RATE = { max: 60, windowMs: 60_000 }

app.use('/api/*', async (c, next) => {
  if (c.req.method !== 'POST') return next()

  const path = c.req.path
  const config = RATE_LIMITS[path]
    ?? (path.match(/^\/api\/puzzles\/[^/]+\/attempt$/) ? ATTEMPT_RATE : null)
    ?? (path.match(/^\/api\/games\/[^/]+\/analyze$/) ? RATE_LIMITS['/api/positions/analyze'] : null)

  if (!config) return next()

  // Session-creating endpoints have no stable player yet — use 'anon'.
  const player = c.get('player')
  const userId = (path === '/api/demo/session' || path === '/api/session')
    ? 'anon'
    : (player?.id ?? 'anon')
  const key = `rl:${userId}:${path.replace(/\/[0-9a-f-]{36}\//g, '/:id/')}`
  const result = checkRateLimit(key, config)
  if (!result.allowed) {
    c.header('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)))
    return c.json({
      error: 'Забагато запитів. Спробуйте пізніше.',
      reason: 'rate_limit_exceeded',
      retry_after_ms: result.retryAfterMs,
    }, 429)
  }

  return next()
})

// Mount modular sub-routers
app.route('/', authRouter)
app.route('/', gamesRouter)
app.route('/', positionsRouter)
app.route('/', openingsRouter)
app.route('/', lichessRouter)
app.route('/', repertoireRouter)
app.route('/', forYouRouter)
app.route('/', assignmentsRouter)
app.route('/', puzzlesRouter)
app.route('/', trainerRouter)
app.route('/', adminRouter)

// Error handling
app.onError((error, c) => {
  if (error instanceof SyntaxError) {
    return c.json({ error: 'Некоректний запит.' }, 400)
  }
  console.error('SCT request failed', error.name)
  return c.json({ error: 'Не вдалося виконати запит. Спробуйте ще раз.' }, 500)
})

app.notFound((c) =>
  c.req.path.startsWith('/auth/')
    ? c.json(
      { error: 'Вхід через Freebuff не увімкнено для цього середовища.' },
      503,
    )
    : c.req.path.startsWith('/api/')
      ? c.json({ error: 'Не знайдено.' }, 404)
      : c.env.ASSETS.fetch(c.req.raw),
)

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const handler = (req: Request) => Promise.resolve(app.fetch(req, env, ctx))
    return authFor(env)?.wrap(handler)(request) ?? handler(request)
  },
  // Optional cron safety net for the durable analysis queue. Correctness does not
  // depend on it: imports drain via waitUntil and polls rescue orphaned jobs.
  scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      initialize(env.DB).then(() =>
        sweep(env.DB, (gameId, onProgress) =>
          runAnalysis(env.DB, gameId, env.EVAL_MODE ?? 'live', env.STOCKFISH_URL, onProgress),
        ),
      ),
    )
  },
}

export { app, type Context, type Env, type Player, initialize, hash, logDenial, resetRateLimits }
