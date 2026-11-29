#!/usr/bin/env node
/**
 * SCT P0 reproduction probe.
 * - D-01: cross-user puzzle attempt + answer leakage + schedule pollution.
 * - D-02 / QR-01: cold import of an 87-half-move PGN, wall-clock measurement.
 *
 * Read-only with respect to source code. Writes rows to the local D1 as any API client would.
 */
import { Chess } from 'chess.js'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ORIGIN = process.env.SCT_ORIGIN || 'http://127.0.0.1:5184'
const OUT_DIR = path.dirname(fileURLToPath(import.meta.url))

class Client {
  constructor(label) {
    this.label = label
    this.cookie = ''
  }

  async request(pathname, { method = 'GET', body, raw = false } = {}) {
    const headers = { Origin: ORIGIN }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (this.cookie) headers.Cookie = this.cookie

    const started = performance.now()
    const res = await fetch(ORIGIN + pathname, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const elapsedMs = Math.round(performance.now() - started)
    const setCookie = res.headers.get('set-cookie')
    if (setCookie) this.cookie = setCookie.split(';')[0]
    const text = await res.text()
    let data
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = text
    }
    return { status: res.status, data, elapsedMs, contentType: res.headers.get('content-type') }
  }

  async session() {
    return this.request('/api/session', { method: 'POST', body: {} })
  }
}

function makeRng(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

/**
 * Build a legal, non-terminal 87-half-move PGN. Avoids immediate mate/stalemate
 * and repeated positions so the game remains importable and analysis-heavy.
 */
function makeLongPgn(targetHalfMoves = 87) {
  for (let seed = 1; seed <= 5000; seed++) {
    const rng = makeRng(seed * 2654435761)
    const chess = new Chess()
    const seen = new Set([chess.fen()])
    let ok = true

    for (let ply = 0; ply < targetHalfMoves; ply++) {
      const legal = chess.moves({ verbose: true })
      if (legal.length === 0) {
        ok = false
        break
      }

      const safe = legal.filter((move) => {
        const clone = new Chess(chess.fen())
        clone.move({ from: move.from, to: move.to, promotion: move.promotion })
        if (clone.isCheckmate() || clone.isStalemate() || clone.isInsufficientMaterial()) return false
        if (clone.isThreefoldRepetition()) return false
        return true
      })
      const pool = safe.length > 0 ? safe : legal
      const move = pool[Math.floor(rng() * pool.length)]
      chess.move({ from: move.from, to: move.to, promotion: move.promotion })

      if (seen.has(chess.fen())) {
        ok = false
        break
      }
      seen.add(chess.fen())
    }

    if (ok && chess.history().length === targetHalfMoves && !chess.isGameOver()) {
      chess.header(
        'Event',
        `SCT QR-01 probe ${Date.now()}-${seed}`,
        'Site',
        'local',
        'Date',
        '2026.11.24',
        'White',
        'Probe White',
        'Black',
        'Probe Black',
        'Result',
        '*',
      )
      return { pgn: chess.pgn(), seed, halfMoves: chess.history().length }
    }
  }
  throw new Error('Could not generate a legal 87-half-move PGN')
}

async function main() {
  const report = {
    started_at: new Date().toISOString(),
    origin: ORIGIN,
    idor: {},
    qr01: {},
  }

  const a = new Client('A')
  const b = new Client('B')

  const sessionA = await a.session()
  const sessionB = await b.session()
  report.idor.session = {
    a: { status: sessionA.status, id: sessionA.data?.id, role: sessionA.data?.role },
    b: { status: sessionB.status, id: sessionB.data?.id, role: sessionB.data?.role },
  }
  if (sessionA.status !== 200 || sessionB.status !== 200) {
    throw new Error(`Session creation failed: A=${sessionA.status}, B=${sessionB.status}`)
  }

  const idorPgn = `[Event "SCT IDOR probe ${Date.now()}"]\n[Site "local"]\n[White "Probe A"]\n[Black "Probe B"]\n[Result "*"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# *`
  const imported = await a.request('/api/games/import', {
    method: 'POST',
    body: { pgn: idorPgn, color: 'b' },
  })
  report.idor.import = {
    status: imported.status,
    elapsedMs: imported.elapsedMs,
    game_id: imported.data?.id,
    puzzles: imported.data?.puzzle_count,
    status_value: imported.data?.status,
  }

  const puzzlesRes = await a.request(`/api/games/${imported.data.id}/puzzles`)
  const puzzle = Array.isArray(puzzlesRes.data) ? puzzlesRes.data[0] : null
  report.idor.owner_puzzle_list = {
    status: puzzlesRes.status,
    count: Array.isArray(puzzlesRes.data) ? puzzlesRes.data.length : null,
    leak_fields: puzzle ? Object.keys(puzzle) : [],
    leaked_correct_move: puzzle?.correct_move ?? null,
    puzzle_id: puzzle?.id ?? null,
  }
  if (!puzzle) throw new Error('No puzzle generated for IDOR probe')

  // B must not be able to see A's game.
  const bGame = await b.request(`/api/games/${imported.data.id}`)
  report.idor.cross_user_game_get = { status: bGame.status, body: bGame.data }

  const scheduleBefore = await b.request('/api/puzzles/schedule')
  const attempt = await b.request(`/api/puzzles/${puzzle.id}/attempt`, {
    method: 'POST',
    body: { answer: puzzle.correct_move, algorithm: 'leitner' },
  })
  const scheduleAfter = await b.request('/api/puzzles/schedule')

  report.idor.cross_user_attempt = {
    status: attempt.status,
    elapsedMs: attempt.elapsedMs,
    body: attempt.data,
  }
  report.idor.schedule_b = {
    before: scheduleBefore.data,
    after: scheduleAfter.data,
  }

  // QR-01: new, uncached game with 87 half-moves.
  const long = makeLongPgn(87)
  report.qr01.pgn = { seed: long.seed, half_moves: long.halfMoves, chars: long.pgn.length }
  const perf = await a.request('/api/games/import', {
    method: 'POST',
    body: { pgn: long.pgn, color: 'w' },
  })
  report.qr01.import = {
    status: perf.status,
    elapsed_ms: perf.elapsedMs,
    within_5s: perf.elapsedMs <= 5000,
    body: perf.data,
  }
  report.qr01.gate = perf.status === 201 && perf.elapsedMs <= 5000 ? 'PASS' : 'FAIL'
  report.qr01.game_id = perf.data?.id ?? null

  report.idor.gate = attempt.status === 403 || attempt.status === 404 ? 'PASS' : 'FAIL'
  report.summary = {
    idor_gate: report.idor.gate,
    qr01_gate: report.qr01.gate,
    qr01_elapsed_ms: perf.elapsedMs,
  }

  const outFile = path.join(OUT_DIR, 'p0-repro-results.json')
  await fs.writeFile(outFile, JSON.stringify(report, null, 2), 'utf8')
  console.log('P0_REPRO_RESULTS=' + outFile)
  console.log(JSON.stringify(report.summary, null, 2))
  console.log('IDOR=' + JSON.stringify(report.idor.cross_user_attempt))
  console.log('SCHEDULE_BEFORE=' + JSON.stringify(report.idor.schedule_b.before))
  console.log('SCHEDULE_AFTER=' + JSON.stringify(report.idor.schedule_b.after))
  console.log('QR01=' + JSON.stringify(report.qr01.import))
}

main().catch((err) => {
  console.error('P0_REPRO_ERROR', err)
  process.exitCode = 1
})
