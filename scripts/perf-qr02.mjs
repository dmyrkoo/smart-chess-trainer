#!/usr/bin/env node
/**
 * QR-02 perf probe: trainer student-progress report latency.
 *
 * Creates a demo student and trainer, links them, then measures the progress
 * endpoint repeatedly. Prints JSON with min/median/max and whether every call
 * stayed within the 3 000 ms budget.
 *
 * Usage:
 *   node scripts/perf-qr02.mjs
 *   SCT_BASE_URL=http://127.0.0.1:5184 node scripts/perf-qr02.mjs
 */
const BASE = (process.env.SCT_BASE_URL || 'http://127.0.0.1:5184').replace(/\/$/, '')
const BUDGET_MS = 3_000
const ITERATIONS = 10

class Client {
  cookie = ''

  async request(path, { method = 'GET', body } = {}) {
    const response = await fetch(`${BASE}/api${path}`, {
      method,
      headers: {
        Origin: BASE,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const cookie = response.headers.get('set-cookie')
    if (cookie) this.cookie = cookie.split(';')[0]
    const data = await response.json()
    if (!response.ok) {
      throw new Error(`${method} ${path} -> ${response.status}: ${JSON.stringify(data)}`)
    }
    return data
  }
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  return sorted[index]
}

async function main() {
  const student = new Client()
  const studentSession = await student.request('/demo/session', {
    method: 'POST',
    body: { role: 'player' },
  })

  const trainer = new Client()
  await trainer.request('/demo/session', { method: 'POST', body: { role: 'trainer' } })
  await trainer.request('/trainer/link', {
    method: 'POST',
    body: { student_id: studentSession.id },
  })

  const durations = []
  let last = null
  for (let i = 0; i < ITERATIONS; i++) {
    const started = performance.now()
    last = await trainer.request(`/trainer/students/${studentSession.id}/progress`)
    durations.push(performance.now() - started)
  }

  const result = {
    ok: durations.every((ms) => ms <= BUDGET_MS),
    budget_ms: BUDGET_MS,
    iterations: ITERATIONS,
    min_ms: Math.round(Math.min(...durations)),
    median_ms: Math.round(percentile(durations, 50)),
    p95_ms: Math.round(percentile(durations, 95)),
    max_ms: Math.round(Math.max(...durations)),
    sample: {
      student_id: last.student_id,
      games_count: last.games_count,
      puzzles_solved: last.puzzles_solved,
      accuracy_pct: last.accuracy_pct,
    },
  }
  console.log(JSON.stringify(result, null, 2))
  process.exit(result.ok ? 0 : 1)
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: error.message, base: BASE }, null, 2))
  process.exit(1)
})
