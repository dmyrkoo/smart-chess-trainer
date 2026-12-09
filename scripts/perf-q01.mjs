#!/usr/bin/env node
/**
 * Q-01 perf probe: fetch + parse of 100 games within 5 s.
 *
 * Offline (default): generates 100 deterministic Lichess-style PGNs with
 * clocks, joins them into one multi-PGN and times the import pipeline:
 * splitMultiPgn -> parsePgnHeaders + Chess.loadPgn + clocksFromGame +
 * ecoFromPgn + timeControlBaseMs. 1 warm-up + 10 measured runs.
 *
 * Online: `node scripts/perf-q01.mjs --live DrNykterstein` fetches 100 games
 * through fetchLichessUserGames and reports network and parse time separately.
 * Rate limit / unreachable is not a benchmark failure (exit 0).
 *
 * Prints one JSON line. Exits non-zero only when offline p95 > 5000 ms.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { splitMultiPgn, parsePgnHeaders } from '../src/shared/pgn-parser.ts'
import { clocksFromGame, ecoFromPgn, timeControlBaseMs } from '../src/shared/pgn-meta.ts'
import { fetchLichessUserGames } from '../src/shared/lichess-games.ts'

const GAME_COUNT = 100
const MIN_PLIES = 30
const MAX_PLIES = 120
const MEASURED_RUNS = 10
const BUDGET_MS = 5_000
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const REPORT_PATH = path.join(ROOT, 'docs', 'bench', 'q01-fetch-parse.md')

// Fixed seed: generation and the generated PGNs are reproducible.
let seed = 0x5eed1234
function random() {
  seed = (seed * 1103515245 + 12345) % 0x80000000
  return seed / 0x80000000
}

const RESULTS = ['1-0', '0-1', '1/2-1/2']
const ECO_CODES = ['C50', 'C65', 'B12', 'B20', 'D06', 'D30', 'A10', 'E60', 'C00', 'B01']
const BASE_MS = 300_000
const INCREMENT_MS = 3_000

/** Random legal line of exactly `target` plies (same walk as perf-qr01). */
function generateLine(target) {
  const chess = new Chess()
  const moves = []

  const search = () => {
    if (moves.length === target) return true
    const candidates = chess
      .moves({ verbose: true })
      .sort((a, b) => `${a.from}${a.to}${a.promotion || ''}`.localeCompare(`${b.from}${b.to}${b.promotion || ''}`))

    // Deterministic shuffle so the line is varied but reproducible.
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
    }

    for (const move of candidates) {
      chess.move(move)
      moves.push(move.san)
      if (moves.length === target) return true
      if (!chess.isGameOver() && !chess.isThreefoldRepetition() && search()) return true
      moves.pop()
      chess.undo()
    }
    return false
  }

  if (!search()) throw new Error(`could not generate a legal ${target}-ply line`)
  return moves
}

function formatClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Remaining clock after every half-move (Lichess writes one comment per move). */
function generateClocks(plies) {
  const remaining = [BASE_MS, BASE_MS]
  const clocks = []
  for (let i = 0; i < plies; i++) {
    const side = i % 2
    const spent = 1_000 + Math.floor(random() * 7_000)
    remaining[side] = Math.max(0, Math.min(BASE_MS, remaining[side] - spent + INCREMENT_MS))
    clocks.push(remaining[side])
  }
  return clocks
}

function renderPgn(index, line, clocks, result) {
  const tags = [
    ['Event', 'Rated Blitz game'],
    ['Site', `https://lichess.org/g${String(index).padStart(7, '0')}`],
    ['Date', '2026.12.02'],
    ['Round', '-'],
    ['White', 'DrNykterstein'],
    ['Black', `Synthetic${String(index + 1).padStart(3, '0')}`],
    ['Result', result],
    ['ECO', ECO_CODES[index % ECO_CODES.length]],
    ['TimeControl', '300+3'],
    ['Termination', 'Normal'],
  ]
  const header = tags.map(([name, value]) => `[${name} "${value}"]`).join('\n')

  const tokens = []
  for (let i = 0; i < line.length; i++) {
    if (i % 2 === 0) tokens.push(`${i / 2 + 1}.`)
    tokens.push(line[i])
    tokens.push(`{[%clk ${formatClock(clocks[i])}]}`)
  }
  tokens.push(result)

  const rows = []
  let current = ''
  for (const token of tokens) {
    if (current && current.length + token.length + 1 > 80) {
      rows.push(current)
      current = token
    } else {
      current = current ? `${current} ${token}` : token
    }
  }
  if (current) rows.push(current)
  return `${header}\n\n${rows.join('\n')}`
}

function generateGames(count) {
  const games = []
  let plies = 0
  for (let i = 0; i < count; i++) {
    const target = MIN_PLIES + Math.floor(random() * (MAX_PLIES - MIN_PLIES + 1))
    const line = generateLine(target)
    const clocks = generateClocks(line.length)
    games.push(renderPgn(i, line, clocks, RESULTS[i % RESULTS.length]))
    plies += line.length
  }
  return { multiPgn: `${games.join('\n\n')}\n`, plies }
}

/** Import pipeline over a multi-PGN; returns counters used for validation. */
function parseMultiPgn(multiPgn) {
  const pgns = splitMultiPgn(multiPgn)
  let plies = 0
  let clocked = 0
  let ecoHeaders = 0
  let ecoFromTags = 0
  let timeControls = 0
  let skipped = 0

  for (const pgn of pgns) {
    const headers = parsePgnHeaders(pgn)
    if (headers.eco) ecoHeaders++

    const chess = new Chess()
    try {
      chess.loadPgn(pgn)
    } catch {
      skipped++
      continue
    }
    const clocks = clocksFromGame(chess)
    clocked += clocks.filter((clock) => clock !== null).length
    plies += clocks.length
    if (ecoFromPgn(pgn) !== null) ecoFromTags++
    if (timeControlBaseMs(pgn) !== null) timeControls++
  }

  return { games: pgns.length, plies, clocked, ecoHeaders, ecoFromTags, timeControls, skipped }
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length))
  return sorted[rank - 1]
}

const round2 = (value) => Math.round(value * 100) / 100

function environment() {
  return {
    node: process.version,
    os: `${os.platform()} ${os.release()}`,
    cpu: os.cpus()[0]?.model.trim() ?? 'unknown',
    date: new Date().toISOString(),
  }
}

function writeReport({ p50, p95, max, totalPlies, pgnBytes }) {
  const env = environment()
  const rows = [
    `# Q-01 — 100 партій: отримання + парсинг (${env.date.slice(0, 10)})`,
    '',
    'Офлайн-вимір (`node scripts/perf-q01.mjs`): 100 синтетичних партій Lichess в одному multi-PGN, 30–120 напівходів. Теги `[Event]`, `[Site]`, `[White]`, `[Black]`, `[Result]`, `[ECO]`, `[TimeControl "300+3"]`; коментар `{[%clk …]}` після кожного ходу. Конвеєр: `splitMultiPgn` → `parsePgnHeaders` + `new Chess().loadPgn()` + `clocksFromGame` + `ecoFromPgn` + `timeControlBaseMs`. Один прогрів + 10 вимірів, p50/p95 за методом найближчого рангу.',
    '',
    '| Метрика | Значення |',
    '|---|---|',
    `| Партій | ${GAME_COUNT} |`,
    `| Напівходів | ${totalPlies} |`,
    `| Розмір multi-PGN | ${(pgnBytes / 1024).toFixed(1)} КБ |`,
    `| p50 | ${p50.toFixed(2)} мс |`,
    `| p95 | ${p95.toFixed(2)} мс |`,
    `| max | ${max.toFixed(2)} мс |`,
    `| Вимога p95 ≤ ${BUDGET_MS} мс | ${p95 <= BUDGET_MS ? 'так' : 'ні'} |`,
    '',
    '## Середовище',
    '',
    `- Node ${env.node}`,
    `- ${env.os}`,
    `- CPU: ${env.cpu}`,
    `- Запуск: ${env.date}`,
    '',
    '## Відтворення',
    '',
    '```powershell',
    'npm run perf:q01',
    'node scripts/perf-q01.mjs --live DrNykterstein',
    '```',
    '',
    '## Примітка',
    '',
    'Мережева частина залежить від Lichess: `--live` окремо міряє `fetchLichessUserGames(nick, { max: 100 })` (мережа) і той самий конвеєр парсингу. Відповіді 404, 429 (`rate_limited`) та недоступність мережі не вважаються провалом бенчмарку — скрипт друкує повідомлення і виходить з кодом 0. User-Agent береться з `SCT_USER_AGENT` у `src/shared/lichess-games.ts`. Скрипт імпортує `.ts` напряму: Node 26 стрипає типи без додаткових прапорців.',
    '',
  ]
  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true })
  fs.writeFileSync(REPORT_PATH, rows.join('\n'))
}

function runOffline() {
  const generated = generateGames(GAME_COUNT)
  const warm = parseMultiPgn(generated.multiPgn)
  if (warm.games !== GAME_COUNT) throw new Error(`splitMultiPgn returned ${warm.games} games, expected ${GAME_COUNT}`)
  if (warm.plies !== generated.plies) throw new Error(`parsed ${warm.plies} plies, generated ${generated.plies}`)
  if (warm.clocked !== generated.plies) throw new Error(`clocks parsed for ${warm.clocked}/${generated.plies} plies`)
  if (warm.ecoHeaders !== GAME_COUNT || warm.ecoFromTags !== GAME_COUNT) throw new Error('ECO tags were not parsed')
  if (warm.timeControls !== GAME_COUNT) throw new Error('TimeControl tags were not parsed')
  if (warm.skipped !== 0) throw new Error(`loadPgn skipped ${warm.skipped} synthetic games`)

  const times = []
  for (let i = 0; i < MEASURED_RUNS; i++) {
    const started = performance.now()
    const parsed = parseMultiPgn(generated.multiPgn)
    times.push(performance.now() - started)
    if (parsed.games !== warm.games || parsed.plies !== warm.plies) throw new Error('non-deterministic parse result')
  }

  const p50 = round2(percentile(times, 50))
  const p95 = round2(percentile(times, 95))
  const max = round2(percentile(times, 100))
  const result = {
    mode: 'offline',
    games: GAME_COUNT,
    p50_ms: p50,
    p95_ms: p95,
    max_ms: max,
    within_5s: p95 <= BUDGET_MS,
  }

  writeReport({
    p50,
    p95,
    max,
    totalPlies: generated.plies,
    pgnBytes: Buffer.byteLength(generated.multiPgn, 'utf8'),
  })

  console.log(JSON.stringify(result))
  process.exitCode = result.within_5s ? 0 : 1
}

const LIVE_ERRORS = {
  not_found: 'гравця не знайдено (HTTP 404)',
  rate_limited: 'Lichess обмежив частоту запитів (HTTP 429), спробуйте пізніше',
  unreachable: 'Lichess недоступний (мережа або таймаут)',
}

async function runLive(username) {
  const networkStarted = performance.now()
  const fetched = await fetchLichessUserGames(username, { max: GAME_COUNT })
  const networkMs = performance.now() - networkStarted

  if ('error' in fetched) {
    console.error(`Онлайн-частина пропущена: ${LIVE_ERRORS[fetched.error] ?? fetched.error}. Це не провал бенчмарку.`)
    process.exitCode = 0
    return
  }

  const parseStarted = performance.now()
  const parsed = parseMultiPgn(fetched.pgn)
  const parseMs = performance.now() - parseStarted

  console.log(
    JSON.stringify({
      mode: 'live',
      user: username,
      requested: GAME_COUNT,
      games: parsed.games,
      plies: parsed.plies,
      skipped: parsed.skipped,
      network_ms: round2(networkMs),
      parse_ms: round2(parseMs),
      total_ms: round2(networkMs + parseMs),
      within_5s: networkMs + parseMs <= BUDGET_MS,
    }),
  )
}

async function main() {
  const args = process.argv.slice(2)
  const liveIndex = args.indexOf('--live')
  if (liveIndex === -1) {
    runOffline()
    return
  }
  const username = args[liveIndex + 1]
  if (!username || username.startsWith('--')) {
    console.error('Використання: node scripts/perf-q01.mjs [--live <nick>]')
    process.exitCode = 2
    return
  }
  await runLive(username)
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: error.message }))
  process.exitCode = 1
})
