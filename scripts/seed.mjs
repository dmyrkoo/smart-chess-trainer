/**
 * Smart Chess Trainer (SCT) — Demo data seed script (D-03 fix).
 *
 * Creates real demo identities (student / trainer / admin) with valid session
 * cookies, links the trainer to the student, and imports a demo game with puzzles.
 *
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

  async demoSession(role) {
    return this.request('/demo/session', { role }, 200)
  }
}

async function main() {
  console.log(`=== Smart Chess Trainer: Seeding Demo Data (${origin}) ===\n`)

  // [1] Create demo identities via the local-only demo endpoint (D-03).
  const student = new Client()
  const studentSession = await student.demoSession('player')
  console.log(`[1] Student: ID=${studentSession.id}, Name=${studentSession.name}, Role=${studentSession.role}`)

  const trainer = new Client()
  const trainerSession = await trainer.demoSession('trainer')
  console.log(`[2] Trainer: ID=${trainerSession.id}, Name=${trainerSession.name}, Role=${trainerSession.role}`)

  const admin = new Client()
  const adminSession = await admin.demoSession('admin')
  console.log(`[3] Admin: ID=${adminSession.id}, Name=${adminSession.name}, Role=${adminSession.role}`)

  // [4] Link trainer -> student (UC-07, FR-14).
  const link = await trainer.request('/trainer/students', {
    student_id: studentSession.id,
  }, 201)
  console.log(`[4] Linked student ${link.student_name} to trainer (expires ${new Date(link.expires_at).toLocaleDateString('uk-UA')})`)

  // [5] Import a demo game with a puzzle (Scholar's Mate).
  const pgn = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#'
  console.log(`[5] Importing demo PGN (Scholar's Mate)...`)
  const game = await student.request('/games/import', { pgn, color: 'b' }, 201)
  console.log(`    Game: ID=${game.id}, Status=${game.status}, Moves=${game.move_count}`)
  console.log(`    Blunders=${game.blunders}, Mistakes=${game.mistakes}, Inaccuracies=${game.inaccuracies}, Puzzles=${game.puzzle_count}`)

  // [6] Verify trainer can see the student's progress (QR-02).
  const progress = await trainer.request(`/trainer/students/${studentSession.id}/progress`)
  console.log(`[6] Trainer progress: games=${progress.games_count}, accuracy=${progress.accuracy_pct}%, puzzles=${progress.puzzles_solved}/${progress.puzzles_total}`)

  console.log(`\n=== Seeding Complete Successfully ===`)
  console.log(`Demo accounts (local only):`)
  console.log(`  Student: ${studentSession.id}`)
  console.log(`  Trainer: ${trainerSession.id}`)
  console.log(`  Admin:   ${adminSession.id}`)
}

main().catch((err) => {
  console.log(`[Info] Seed failed: ${err.message}`)
  console.log(`Make sure the dev server is running: npm run dev`)
  process.exitCode = 1
})
