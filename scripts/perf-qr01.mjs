#!/usr/bin/env node
/**
 * QR-01 perf probe: cold import of an 87-half-move PGN.
 *
 * Usage:
 *   node scripts/perf-qr01.mjs                 # against http://127.0.0.1:5184
 *   SCT_BASE_URL=http://127.0.0.1:5184 node scripts/perf-qr01.mjs
 *
 * Prints one JSON line with elapsed_ms, within_5s, final status, positions and
 * puzzles. Exits non-zero when the response exceeds 5 s or analysis fails.
 */
import { Chess } from 'chess.js'

const BASE = (process.env.SCT_BASE_URL || 'http://127.0.0.1:5184').replace(/\/$/, '')
const TARGET_PLIES = 87
const RESPONSE_BUDGET_MS = 5_000
const COMPLETE_TIMEOUT_MS = 120_000

let seed = 0x5eed1234
function random() {
  seed = (seed * 1103515245 + 12345) % 0x80000000
  return seed / 0x80000000
}

function generateLine() {
  const chess = new Chess()
  const moves = []

  const search = () => {
    if (moves.length === TARGET_PLIES) return true
    const candidates = chess
      .moves({ verbose: true })
      .filter((move) => {
        const clone = new Chess(chess.fen())
        clone.move(move)
        return !clone.isGameOver() && !clone.isThreefoldRepetition()
      })
      .sort((a, b) => `${a.from}${a.to}${a.promotion || ''}`.localeCompare(`${b.from}${b.to}${b.promotion || ''}`))

    // Shuffle deterministically so the line is varied but reproducible.
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
    }

    for (const move of candidates) {
      chess.move(move)
      moves.push(move.san)
      if (search()) return true
      moves.pop()
      chess.undo()
    }
    return false
  }

  if (!search()) throw new Error('could not generate a legal 87-ply line')
  return moves
}

function toPgn(moves) {
  const parts = []
  for (let i = 0; i < moves.length; i++) {
    if (i % 2 === 0) parts.push(`${i / 2 + 1}.`)
    parts.push(moves[i])
  }
  parts.push('*')
  return `[Event "QR-01 87-ply probe"]\n[Site "local"]\n[Date "2026.01.01"]\n[White "Probe"]\n[Black "Probe"]\n[Result "*"]\n\n${parts.join(' ')}`
}

async function main() {
  const pgn = toPgn(generateLine())
  const started = Date.now()

  const sessionRes = await fetch(`${BASE}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: '{}',
  })
  if (!sessionRes.ok) throw new Error(`session failed: HTTP ${sessionRes.status}`)
  const cookie = (sessionRes.headers.get('set-cookie') || '').split(';')[0]

  const importRes = await fetch(`${BASE}/api/games/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookie },
    body: JSON.stringify({ pgn, color: 'w' }),
  })
  const elapsedMs = Date.now() - started
  const summary = await importRes.json()
  if (!importRes.ok) {
    console.log(JSON.stringify({ ok: false, http_status: importRes.status, error: summary, elapsed_ms: elapsedMs }))
    process.exit(1)
  }

  const gameId = summary.id
  const deadline = Date.now() + COMPLETE_TIMEOUT_MS
  let status = null
  let transitions = []
  while (Date.now() < deadline) {
    const res = await fetch(`${BASE}/api/games/${gameId}/status`, {
      headers: { Origin: BASE, Cookie: cookie },
    })
    status = await res.json()
    const key = `${status.status}:${status.positions_evaluated}/${status.positions_total}`
    if (transitions[transitions.length - 1] !== key) transitions.push(key)
    if (status.status === 'complete' || status.status === 'failed') break
    await new Promise((resolve) => setTimeout(resolve, 250))
  }

  const gameRes = await fetch(`${BASE}/api/games/${gameId}`, {
    headers: { Origin: BASE, Cookie: cookie },
  })
  const game = gameRes.ok ? await gameRes.json() : {}

  const result = {
    ok: status?.status === 'complete',
    elapsed_ms: elapsedMs,
    within_5s: elapsedMs <= RESPONSE_BUDGET_MS,
    immediate_status: summary.status,
    final_status: status?.status ?? 'timeout',
    move_count: status?.move_count ?? null,
    positions_total: status?.positions_total ?? null,
    positions_evaluated: status?.positions_evaluated ?? null,
    puzzle_count: game.puzzle_count ?? null,
    transitions,
  }
  console.log(JSON.stringify(result, null, 2))
  process.exit(result.ok && result.within_5s ? 0 : 1)
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: error.message, base: BASE }, null, 2))
  process.exit(1)
})
