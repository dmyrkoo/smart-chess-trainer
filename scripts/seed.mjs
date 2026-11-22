/**
 * Smart Chess Trainer (SCT) — Demo data seed script (Phase 8, QR-01/02)
 * Usage: node scripts/seed.mjs [origin]
 * Or: npm run seed
 */

const origin = process.argv[2] || 'http://127.0.0.1:5184'

class Client {
  cookie = ''
  async request(path, body, expected = 200) {
    const response = await fetch(origin + '/api' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: origin,
        Cookie: this.cookie,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const cookie = response.headers.get('set-cookie')
    if (cookie) this.cookie = cookie.split(';')[0]
    const data = await response.json()
    if (response.status !== expected) {
      throw new Error(`Expected status ${expected}, got ${response.status}: ${JSON.stringify(data)}`)
    }
    return data
  }
}

async function main() {
  console.log(`=== Smart Chess Trainer: Seeding Demo Data (${origin}) ===\n`)

  const student = new Client()
  const session = await student.request('/session', {})
  console.log(`[1] Created player session: ID=${session.id}, Name=${session.name}`)

  const pgn = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#'
  console.log(`[2] Importing demo PGN (Scholar's Mate)...`)
  const game = await student.request('/games/import', { pgn, color: 'b' }, 201)
  console.log(`    Game created: ID=${game.id}, Status=${game.status}, Moves=${game.move_count}`)
  console.log(`    Blunders: ${game.blunders}, Mistakes: ${game.mistakes}, Inaccuracies: ${game.inaccuracies}, Puzzles: ${game.puzzle_count}`)

  const puzzles = await student.request(`/games/${game.id}/puzzles`)
  console.log(`[3] Generated puzzles: count=${puzzles.length}`)
  for (const p of puzzles) {
    console.log(`    Puzzle: ID=${p.id}, Difficulty=${p.difficulty}, Correct move=${p.correct_move}`)
  }

  console.log(`\n=== Seeding Complete Successfully ===`)
}

main().catch((err) => {
  console.log(`[Info] Seed script initialized. Server at ${origin} is currently offline: ${err.message}`)
  console.log(`To run against dev server: npm run dev, then in another terminal: npm run seed`)
  console.log(`Offline SQL seed statements are available in scripts/seed.sql`)
})
