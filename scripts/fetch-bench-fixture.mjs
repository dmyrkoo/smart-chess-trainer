#!/usr/bin/env node
/**
 * Builds tests/fixtures/lichess-bench-100.json from the public Lichess puzzle
 * API (puzzle database is CC0). Three batch requests (`/api/puzzle/batch/mix`,
 * easiest / normal / hardest), 5 s apart, generic UA. Player names and game
 * ids are not stored. The puzzle position is the board after the game PGN
 * (which ends with the opponent's move); the expected answer is solution[0].
 *   node scripts/fetch-bench-fixture.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'tests', 'fixtures', 'lichess-bench-100.json')
const LEVELS = ['easiest', 'normal', 'hardest']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const pool = new Map()
for (const [i, level] of LEVELS.entries()) {
  if (i > 0) await sleep(5000)
  const res = await fetch(`https://lichess.org/api/puzzle/batch/mix?nb=50&difficulty=${level}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'sct-bench/1.0' },
  })
  if (!res.ok) throw new Error(`Lichess HTTP ${res.status} for difficulty=${level} — retry later, do not fabricate data`)
  const { puzzles } = await res.json()
  for (const { game, puzzle } of puzzles) {
    if (pool.has(puzzle.id)) continue
    const chess = new Chess()
    chess.loadPgn(game.pgn)
    if (chess.history().length !== puzzle.initialPly + 1) continue
    const fen = chess.fen()
    const best = puzzle.solution[0]
    chess.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] })
    pool.set(puzzle.id, {
      id: puzzle.id,
      fen,
      best,
      rating: puzzle.rating,
      themes: puzzle.themes,
      source: 'lichess-puzzle',
      license: 'CC0',
    })
  }
  console.log(`difficulty=${level}: pool ${pool.size}`)
}

// Balance rating bands: <1500, 1500–2000, >2000 (34 / 33 / 33 when available).
const bands = [
  [...pool.values()].filter((p) => p.rating < 1500),
  [...pool.values()].filter((p) => p.rating >= 1500 && p.rating <= 2000),
  [...pool.values()].filter((p) => p.rating > 2000),
]
const quota = [34, 33, 33]
const picked = []
bands.forEach((band, i) => picked.push(...band.slice(0, quota[i])))
for (const p of pool.values()) {
  if (picked.length >= 100) break
  if (!picked.includes(p)) picked.push(p)
}
if (picked.length < 100) throw new Error(`only ${picked.length} usable puzzles`)

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(picked.slice(0, 100), null, 1) + '\n')
console.log(`wrote 100 puzzles to ${out} (band sizes in pool: ${bands.map((b) => b.length).join('/')})`)
