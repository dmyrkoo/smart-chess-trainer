#!/usr/bin/env node
/**
 * Durable-queue stress test (QR-01 at scale): 50 parallel PGN imports must all
 * reach a terminal analysis state with 0 stuck jobs.
 *
 *   npm run build && npm run stress:imports [-- --restart-drill] [-- --live]
 *
 * Starts its own `wrangler dev` on the built worker (dist/chess) at port 8791
 * with a private local D1 state, EVAL_MODE=static by default (deterministic,
 * no external API). `--restart-drill` kills the server ~2 s after the imports
 * are accepted and starts it again; jobs must be recovered by the queue.
 * Rate limiting stays enabled: imports are spread over 5 guest sessions
 * (10/min each) and any 429 is retried after Retry-After.
 * Prints one JSON summary line.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 8791
const BASE = `http://127.0.0.1:${PORT}`
const GAMES = 50
const SESSIONS = 5
// Static minimax costs ~3.5 s CPU per game and wrangler dev runs one single-threaded
// isolate, so 50 games need ~3 min of pure CPU locally; allow 10 min for terminal state.
const DEADLINE_MS = Number(process.env.STRESS_DEADLINE_MS || 600_000)
const restartDrill = process.argv.includes('--restart-drill')
const evalMode = process.argv.includes('--live') ? 'live' : 'static'
const config = join(root, 'dist', 'chess', 'wrangler.json')
const persist = mkdtempSync(join(tmpdir(), 'sct-stress-'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

if (!existsSync(config)) {
  console.error('stress-imports: dist/chess/wrangler.json missing — run `npm run build` first.')
  process.exit(1)
}

function wranglerArgs(...extra) {
  return ['wrangler', ...extra, '-c', config, '--persist-to', persist]
}

let server = null
async function startServer() {
  const busy = await fetch(`${BASE}/`).then(() => true, () => false)
  if (busy) throw new Error(`port ${PORT} is already in use — stop the other server first`)
  server = spawn(
    'npx',
    [...wranglerArgs('dev'), '--port', String(PORT), '--ip', '127.0.0.1',
      '--var', `EVAL_MODE:${evalMode}`, '--var', `APP_ORIGIN:${BASE}`],
    { cwd: root, shell: true, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  server.stdout.on('data', () => {})
  server.stderr.on('data', () => {})
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`${BASE}/api/session`, { method: 'POST', headers: { Origin: BASE, 'Content-Type': 'application/json' }, body: '{}' })
      if (res.ok) return
    } catch {
      // not up yet
    }
    await sleep(500)
  }
  throw new Error('wrangler dev did not start')
}

function stopServer() {
  if (!server) return
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'])
  else server.kill('SIGTERM')
  server = null
}

function randomPgn(seed) {
  // Deterministic, distinct legal games (different seeds → different pgn_hash).
  let s = seed * 9301 + 49297
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  const chess = new Chess()
  const plies = 40 + (seed % 50)
  while (chess.history().length < plies && !chess.isGameOver()) {
    const moves = chess.moves()
    chess.move(moves[Math.floor(rand() * moves.length)])
  }
  chess.setHeader("Event", `stress ${seed}`)
  chess.setHeader("Site", "local")
  return chess.pgn()
}

async function session() {
  const res = await fetch(`${BASE}/api/session`, {
    method: 'POST',
    headers: { Origin: BASE, 'Content-Type': 'application/json' },
    body: '{}',
  })
  return res.headers.get('set-cookie').split(';')[0]
}

let retries429 = 0
const importLatencies = []
async function importGame(cookie, pgn) {
  const t = Date.now()
  try {
    return await importOnce(cookie, pgn)
  } finally {
    importLatencies.push(Date.now() - t)
  }
}

async function importOnce(cookie, pgn) {
  for (;;) {
    const res = await fetch(`${BASE}/api/games/import`, {
      method: 'POST',
      headers: { Origin: BASE, 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ pgn, color: 'w' }),
    })
    if (res.status === 429) {
      retries429++
      await sleep(Number(res.headers.get('Retry-After') || 1) * 1000)
      continue
    }
    return { status: res.status, body: await res.json() }
  }
}

async function pollStatus(cookie, id) {
  try {
    const res = await fetch(`${BASE}/api/games/${id}/status`, { headers: { Origin: BASE, Cookie: cookie } })
    if (!res.ok && process.env.STRESS_DEBUG) console.error('status', res.status, await res.text())
    return res.ok ? (await res.json()).status : 'unreachable'
  } catch (err) {
    if (process.env.STRESS_DEBUG) console.error('poll error', String(err?.cause ?? err))
    return 'unreachable'
  }
}

async function queueHealth() {
  // Admin metrics expose analysis_job counts; a local demo admin session reads them.
  const res = await fetch(`${BASE}/api/demo/session`, {
    method: 'POST',
    headers: { Origin: BASE, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'admin' }),
  })
  const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? ''
  const metrics = await fetch(`${BASE}/api/admin/metrics`, { headers: { Origin: BASE, Cookie: cookie } })
  return (await metrics.json()).queue
}

try {
  await startServer()
  if (process.env.STRESS_DEBUG) console.error('server up')
  const cookies = []
  for (let i = 0; i < SESSIONS; i++) cookies.push(await session())

  const started = Date.now()
  const imports = await Promise.all(
    Array.from({ length: GAMES }, (_, i) =>
      importGame(cookies[i % SESSIONS], randomPgn(i + 1)).then((r) => ({ ...r, cookie: cookies[i % SESSIONS], t0: Date.now() })),
    ),
  )
  const accepted = imports.filter((r) => r.status === 201)
  if (process.env.STRESS_DEBUG) {
    console.error(`imports done in ${Date.now() - started}ms; sorted latencies: ${[...importLatencies].sort((a, b) => a - b).join(',')}`)
  }
  if (accepted.length < imports.length) console.error("rejected sample:", JSON.stringify(imports.find((r) => r.status !== 201)).slice(0, 300))

  if (restartDrill) {
    await sleep(2000)
    stopServer()
    await sleep(1000)
    await startServer()
  }

  const done = new Map()
  while (done.size < accepted.length && Date.now() - started < DEADLINE_MS) {
    await Promise.all(
      accepted
        .filter((r) => !done.has(r.body.id))
        .map(async (r) => {
          const status = await pollStatus(r.cookie, r.body.id)
          if (status === 'complete' || status === 'failed') done.set(r.body.id, { status, ms: Date.now() - started })
        }),
    )
    if (process.env.STRESS_DEBUG) console.error(`round t=${Date.now() - started}ms terminal=${done.size}`)
    await sleep(500)
  }

  const times = [...done.values()].map((d) => d.ms).sort((a, b) => a - b)
  const pct = (p) => times[Math.min(times.length - 1, Math.ceil(times.length * p) - 1)] ?? null
  const queue = await queueHealth()
  stopServer()
  const summary = {
    mode: restartDrill ? 'restart-drill' : 'normal',
    eval_mode: evalMode,
    games: GAMES,
    accepted: accepted.length,
    terminal: done.size,
    complete: [...done.values()].filter((d) => d.status === 'complete').length,
    failed: [...done.values()].filter((d) => d.status === 'failed').length,
    stuck: queue.stuck + queue.queued + queue.analyzing,
    queue,
    p50_ms: pct(0.5),
    p95_ms: pct(0.95),
    max_ms: times.at(-1) ?? null,
    retries_429: retries429,
    import_p95_ms: importLatencies.sort((a, b) => a - b)[Math.ceil(importLatencies.length * 0.95) - 1],
    import_p50_ms: importLatencies[Math.ceil(importLatencies.length * 0.5) - 1],
    import_max_ms: importLatencies.at(-1),
  }
  console.log(JSON.stringify(summary))
  const ok = summary.accepted === GAMES && summary.terminal === GAMES && summary.stuck === 0
  process.exitCode = ok ? 0 : 1
} finally {
  stopServer()
  try {
    rmSync(persist, { recursive: true, force: true })
  } catch {
    // Windows can hold the SQLite files briefly; the temp dir is disposable.
  }
}
