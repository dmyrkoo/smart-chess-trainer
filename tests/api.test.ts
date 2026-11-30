/**
 * Hermetic API tests for the SCT Hono worker.
 *
 * Drives the exported `app` with real Request/Response objects, real cookies,
 * and a fresh `node:sqlite`-backed D1 per suite. No dev server, no network.
 */
import { describe, it, before, after, beforeEach } from 'node:test'
import { Chess } from 'chess.js'
import assert from 'node:assert/strict'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { migratePuzzleTable } from '../src/worker/db/schema.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'

interface TestEnv {
    DB: SqliteD1
    APP_ORIGIN: string
    EVAL_MODE: 'static' | 'live'
    ASSETS: { fetch: (req: Request) => Promise<Response> }
}

function makeEnv(appOrigin = ORIGIN): TestEnv {
    resetRateLimits()
    return {
        DB: new SqliteD1(),
        APP_ORIGIN: appOrigin,
        EVAL_MODE: 'static',
        ASSETS: {
            fetch: () => Promise.resolve(new Response('not found', { status: 404 })),
        },
    }
}

const ctx = {
    waitUntil: (p: Promise<unknown>) => Promise.resolve(p),
    passThroughOnException: () => { },
    props: {},
}

class Client {
    cookie = ''
    private readonly env: TestEnv

    constructor(env: TestEnv) {
        this.env = env
    }

    async request(
        pathname: string,
        { method = 'GET', body, origin = ORIGIN, rawBody, contentType }: {
            method?: string
            body?: unknown
            origin?: string | null
            rawBody?: string
            contentType?: string
        } = {},
    ): Promise<{ status: number; body: unknown; headers: Headers }> {
        const headers = new Headers()
        if (origin) headers.set('Origin', origin)
        if (body !== undefined) headers.set('Content-Type', 'application/json')
        if (contentType) headers.set('Content-Type', contentType)
        if (this.cookie) headers.set('Cookie', this.cookie)

        const req = new Request(ORIGIN + pathname, {
            method,
            headers,
            body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
        })

        const res = await app.fetch(req, this.env as unknown as Record<string, unknown>, ctx)
        const setCookie = res.headers.get('set-cookie')
        if (setCookie) this.cookie = setCookie.split(';')[0]
        const text = await res.text()
        let parsed: unknown = null
        try {
            parsed = text ? JSON.parse(text) : null
        } catch {
            parsed = text
        }
        return { status: res.status, body: parsed, headers: res.headers }
    }

    async session() {
        return this.request('/api/session', { method: 'POST', body: {} })
    }

    /**
     * QR-01: imports return 201 while analysis runs via waitUntil.
     * Poll the status endpoint until the background job finishes.
     */
    async waitForComplete(gameId: string, timeoutMs = 15_000): Promise<{ status: string; positions_unevaluated: number }> {
        const started = Date.now()
        let last: { status: string; positions_unevaluated: number } = {
            status: 'unknown',
            positions_unevaluated: -1,
        }
        while (Date.now() - started < timeoutMs) {
            const res = await this.request(`/api/games/${gameId}/status`)
            last = res.body as { status: string; positions_unevaluated: number }
            if (last.status === 'complete' || last.status === 'failed') return last
            await new Promise((resolve) => setTimeout(resolve, 25))
        }
        throw new Error(`game ${gameId} did not finish in ${timeoutMs}ms (last: ${last.status})`)
    }
}

const SCHOLARS_MATE = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#'

describe('SCT API — auth & session (UC-08)', () => {
    let env: TestEnv
    beforeEach(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('creates a guest session with a player role', async () => {
        const c = new Client(env)
        const res = await c.session()
        assert.equal(res.status, 200)
        const s = res.body as { id: string; role: string; signedIn: boolean }
        assert.ok(s.id)
        assert.equal(s.role, 'player')
        assert.equal(s.signedIn, false)
        assert.ok(c.cookie.startsWith('sct-local='))
    })

    it('ignores a role supplied in the session JSON (no privilege escalation)', async () => {
        const c = new Client(env)
        const res = await c.request('/api/session', {
            method: 'POST',
            body: { role: 'admin', name: 'Самозваний адмін' },
        })
        assert.equal(res.status, 200)
        const s = res.body as { role: string; signedIn: boolean }
        assert.equal(s.role, 'player')
        assert.equal(s.signedIn, false)
    })

    it('returns 401 without a session cookie', async () => {
        const c = new Client(env)
        const res = await c.request('/api/games')
        assert.equal(res.status, 401)
    })

    it('returns 401 on /api/puzzles/due without a session cookie', async () => {
        const c = new Client(env)
        const res = await c.request('/api/puzzles/due')
        assert.equal(res.status, 401)
    })

    it('rejects a cross-site Origin with 403', async () => {
        const c = new Client(env)
        await c.session()
        const res = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'w' },
            origin: 'http://evil.example.com',
        })
        assert.equal(res.status, 403)
    })

    it('rejects a state-changing request with no Origin and no Sec-Fetch-Site (fail closed)', async () => {
        const c = new Client(env)
        await c.session()
        const res = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'w' },
            origin: null,
        })
        assert.equal(res.status, 403)
    })

    it('rejects a non-JSON body with 415', async () => {
        const c = new Client(env)
        await c.session()
        const res = await c.request('/api/games/import', {
            method: 'POST',
            rawBody: 'plain text',
            contentType: 'text/plain',
        })
        assert.equal(res.status, 415)
    })
})

describe('SCT API — import & review (UC-01, FR-01/03/04/08)', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('imports a small PGN fast (201 queued) and completes in the background', async () => {
        const c = new Client(env)
        await c.session()
        const started = Date.now()
        const res = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'b' },
        })
        const elapsed = Date.now() - started
        assert.equal(res.status, 201)
        const summary = res.body as { id: string; status: string; move_count: number }
        // QR-01: the response must not wait for analysis; the durable job is queued.
        assert.equal(summary.status, 'queued')
        assert.equal(summary.move_count, 7)
        assert.ok(elapsed < 3_000, `import response took ${elapsed}ms`)

        const finished = await c.waitForComplete(summary.id)
        assert.equal(finished.status, 'complete')
        assert.equal(finished.positions_unevaluated, 0)

        const moves = await c.request(`/api/games/${summary.id}/moves`)
        assert.equal(moves.status, 200)
        assert.equal((moves.body as unknown[]).length, 7)
    })

    it('reuses cached evaluations when importing a different game (QR-01 cache)', async () => {
        const c = new Client(env)
        await c.session()
        const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
        const before = await env.DB.prepare(
            'SELECT evaluated_at, source FROM position_eval WHERE fen_norm = ?',
        )
            .bind(startFen)
            .first<{ evaluated_at: number; source: string }>()
        assert.ok(before, 'the start position must already be evaluated')

        const res = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: '1. d4 d5 2. c4 e6', color: 'w' },
        })
        assert.equal(res.status, 201)
        const finished = await c.waitForComplete((res.body as { id: string }).id)
        assert.equal(finished.status, 'complete')

        const after = await env.DB.prepare(
            'SELECT evaluated_at, source FROM position_eval WHERE fen_norm = ?',
        )
            .bind(startFen)
            .first<{ evaluated_at: number; source: string }>()
        assert.equal(after?.evaluated_at, before.evaluated_at, 'cached row must keep evaluated_at')
        assert.equal(after?.source, before.source, 'cached row must keep source')
    })

    it('rejects a duplicate PGN with 409', async () => {
        const c = new Client(env)
        await c.session()
        const first = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE + ' ', color: 'w' },
        })
        // Same normalized PGN → duplicate
        const dup = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE + ' ', color: 'w' },
        })
        assert.ok(first.status === 201 || first.status === 409)
        assert.equal(dup.status, 409)
    })

    it('rejects an empty PGN with 400', async () => {
        const c = new Client(env)
        await c.session()
        const res = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: '', color: 'w' },
        })
        assert.equal(res.status, 400)
    })
})

describe('SCT API — FEN analysis (UC-02, FR-02)', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('analyzes a FEN and caches the result', async () => {
        const c = new Client(env)
        await c.session()
        const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
        const first = await c.request('/api/positions/analyze', {
            method: 'POST',
            body: { fen },
        })
        assert.equal(first.status, 200)
        const firstBody = first.body as { cached: boolean; score_cp: number }
        assert.equal(firstBody.cached, false)

        const second = await c.request('/api/positions/analyze', {
            method: 'POST',
            body: { fen },
        })
        assert.equal(second.status, 200)
        const secondBody = second.body as { cached: boolean }
        assert.equal(secondBody.cached, true)
    })

    it('rejects a malformed FEN with 400', async () => {
        const c = new Client(env)
        await c.session()
        const res = await c.request('/api/positions/analyze', {
            method: 'POST',
            body: { fen: 'not a fen' },
        })
        assert.equal(res.status, 400)
    })
})

describe('SCT API — RBAC (UC-08, FR-15)', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('denies trainer endpoints to a player with 403', async () => {
        const c = new Client(env)
        await c.session()
        const res = await c.request('/api/trainer/students')
        assert.equal(res.status, 403)
    })

    it('conceals another player\'s game with 404', async () => {
        const owner = new Client(env)
        await owner.session()
        const imported = await owner.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'w' },
        })
        const gameId = (imported.body as { id: string }).id

        const other = new Client(env)
        await other.session()
        for (const path of [
            `/api/games/${gameId}`,
            `/api/games/${gameId}/moves`,
            `/api/games/${gameId}/status`,
        ]) {
            const res = await other.request(path)
            assert.equal(res.status, 404, `${path} must hide a private game`)
        }
        const analyze = await other.request(`/api/games/${gameId}/analyze`, {
            method: 'POST',
            body: {},
        })
        assert.ok(
            analyze.status === 403 || analyze.status === 404,
            `foreign analyze must be 403/404, got ${analyze.status}`,
        )
    })
})

describe('SCT API — schema (FR-01..FR-15)', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('creates all 9 domain tables', async () => {
        const c = new Client(env)
        await c.session() // triggers initialize()
        const rows = env.DB.queryAll<{ name: string }>(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
        )
        const tables = new Set(rows.map((r) => r.name))
        for (const expected of [
            'users',
            'trainer_student',
            'game',
            'position_eval',
            'game_move',
            'move_classification',
            'puzzle',
            'puzzle_attempt',
            'access_denial_log',
        ]) {
            assert.ok(tables.has(expected), `missing table: ${expected}`)
        }
    })
})

describe('SCT API — puzzle security (D-01 IDOR, D-10 UCI, answer leak)', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('does not leak correct_move in GET /puzzles or /due', async () => {
        const owner = new Client(env)
        await owner.session()
        const imported = await owner.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'b' },
        })
        const gameId = (imported.body as { id: string }).id
        // Analysis runs on the durable background queue; wait for it like a client would.
        await owner.waitForComplete(gameId)

        const list = await owner.request(`/api/games/${gameId}/puzzles`)
        const puzzles = list.body as Array<Record<string, unknown>>
        assert.ok(puzzles.length > 0)
        for (const p of puzzles) {
            assert.equal('correct_move' in p, false, 'correct_move must not leak in list')
        }

        const due = await owner.request('/api/puzzles/due')
        const dueArr = (due.body as { items: Array<Record<string, unknown>> }).items
        for (const p of dueArr) {
            assert.equal('correct_move' in p, false, 'correct_move must not leak in due')
        }
    })

    it('denies a cross-user puzzle attempt with 403 and does not pollute schedule (D-01)', async () => {
        const owner = new Client(env)
        const ownerId = ((await owner.session()).body as { id: string }).id
        const imported = await owner.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'b' },
        })
        const gameId = (imported.body as { id: string }).id
        const list = await owner.request(`/api/games/${gameId}/puzzles`)
        const puzzle = (list.body as Array<{ id: string }>)[0]

        const attacker = new Client(env)
        await attacker.session()
        const before = await attacker.request('/api/puzzles/schedule')
        const beforeTotal = (before.body as { total: number }).total
        const savedAttempts = () => env.DB.queryAll('SELECT * FROM puzzle_attempt WHERE puzzle_id = ?', puzzle.id)
        const original = savedAttempts()
        const hidden = await attacker.request(`/api/games/${gameId}/puzzles`)
        assert.equal(hidden.status, 403)
        const foreignQueue = await attacker.request(`/api/puzzles/due?player_id=${ownerId}`)
        assert.equal(foreignQueue.status, 403)
        const due = await attacker.request('/api/puzzles/due')
        assert.equal(due.status, 200)
        assert.ok(!JSON.stringify((due.body as { items: unknown[] }).items).includes(puzzle.id))

        const attempt = await attacker.request(`/api/puzzles/${puzzle.id}/attempt`, {
            method: 'POST',
            body: { answer: 'g7g6', algorithm: 'leitner' },
        })
        assert.equal(attempt.status, 403)

        const after = await attacker.request('/api/puzzles/schedule')
        const afterTotal = (after.body as { total: number }).total
        assert.deepEqual(savedAttempts(), original)
        assert.equal(afterTotal, beforeTotal, 'attacker schedule must not change')
    })

    it('rejects an invalid UCI answer with 400 (D-10)', async () => {
        const owner = new Client(env)
        await owner.session()
        const imported = await owner.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'b' },
        })
        const gameId = (imported.body as { id: string }).id
        const list = await owner.request(`/api/games/${gameId}/puzzles`)
        const puzzle = (list.body as Array<{ id: string }>)[0]

        const bad = await owner.request(`/api/puzzles/${puzzle.id}/attempt`, {
            method: 'POST',
            body: { answer: 'zzzz', algorithm: 'leitner' },
        })
        assert.equal(bad.status, 400)

        const illegal = await owner.request(`/api/puzzles/${puzzle.id}/attempt`, {
            method: 'POST',
            body: { answer: 'e2e4', algorithm: 'leitner' },
        })
        // e2e4 is well-formed but illegal in the Scholar's Mate puzzle position
        assert.equal(illegal.status, 400)
    })

    it('returns correct_move only after a legal attempt', async () => {
        const owner = new Client(env)
        await owner.session()
        const imported = await owner.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'b' },
        })
        const gameId = (imported.body as { id: string }).id
        const list = await owner.request(`/api/games/${gameId}/puzzles`)
        const puzzle = (list.body as Array<{ id: string }>)[0]

        // Read the actual correct move from the DB (static evaluator decides it).
        const row = env.DB.queryFirst<{ correct_move: string }>(
            'SELECT correct_move FROM puzzle WHERE id = ?',
            puzzle.id,
        )
        assert.ok(row, 'puzzle row must exist')
        const correctMove = row!.correct_move

        const res = await owner.request(`/api/puzzles/${puzzle.id}/attempt`, {
            method: 'POST',
            body: { answer: correctMove, algorithm: 'leitner' },
        })
        assert.equal(res.status, 200)
        const body = res.body as { correct: boolean; correct_move: string }
        assert.equal(body.correct, true)
        assert.equal(body.correct_move, correctMove)
    })
})

describe('SCT API — demo access (D-03)', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('creates a trainer via the local demo endpoint and can list students', async () => {
        const trainer = new Client(env)
        const res = await trainer.request('/api/demo/session', {
            method: 'POST',
            body: { role: 'trainer' },
        })
        assert.equal(res.status, 200)
        const s = res.body as { role: string; signedIn: boolean }
        assert.equal(s.role, 'trainer')
        assert.equal(s.signedIn, true)

        const list = await trainer.request('/api/trainer/students')
        assert.equal(list.status, 200)
        assert.ok(Array.isArray(list.body))
    })

    it('creates an admin and can access trainer endpoints', async () => {
        const admin = new Client(env)
        const res = await admin.request('/api/demo/session', {
            method: 'POST',
            body: { role: 'admin' },
        })
        assert.equal(res.status, 200)
        const list = await admin.request('/api/trainer/students')
        assert.equal(list.status, 200)
    })

    it('links a trainer to a student and reads progress', async () => {
        const student = new Client(env)
        const studentSession = await student.request('/api/demo/session', {
            method: 'POST',
            body: { role: 'player' },
        })
        const studentId = (studentSession.body as { id: string }).id

        const trainer = new Client(env)
        await trainer.request('/api/demo/session', { method: 'POST', body: { role: 'trainer' } })

        const link = await trainer.request('/api/trainer/students', {
            method: 'POST',
            body: { student_id: studentId },
        })
        assert.equal(link.status, 201)

        const progress = await trainer.request(`/api/trainer/students/${studentId}/progress`)
        assert.equal(progress.status, 200)
        const p = progress.body as { student_id: string }
        assert.equal(p.student_id, studentId)
    })
})

describe('SCT API — trainer FR-14 (period, dedupe, unlink)', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('does not create duplicate links on re-link', async () => {
        resetRateLimits()
        const student = new Client(env)
        const s = await student.request('/api/demo/session', { method: 'POST', body: { role: 'player' } })
        const studentId = (s.body as { id: string }).id

        const trainer = new Client(env)
        await trainer.request('/api/demo/session', { method: 'POST', body: { role: 'trainer' } })

        await trainer.request('/api/trainer/students', { method: 'POST', body: { student_id: studentId } })
        await trainer.request('/api/trainer/students', { method: 'POST', body: { student_id: studentId } })

        const list = await trainer.request('/api/trainer/students')
        const arr = list.body as Array<{ student_id: string }>
        const count = arr.filter((x) => x.student_id === studentId).length
        assert.equal(count, 1, 're-link must not duplicate the active link')
    })

    it('unlinks a student and then denies progress access', async () => {
        resetRateLimits()
        const student = new Client(env)
        const s = await student.request('/api/demo/session', { method: 'POST', body: { role: 'player' } })
        const studentId = (s.body as { id: string }).id

        const trainer = new Client(env)
        await trainer.request('/api/demo/session', { method: 'POST', body: { role: 'trainer' } })
        await trainer.request('/api/trainer/students', { method: 'POST', body: { student_id: studentId } })

        const del = await trainer.request(`/api/trainer/students/${studentId}`, { method: 'DELETE' })
        assert.equal(del.status, 200)

        const progress = await trainer.request(`/api/trainer/students/${studentId}/progress`)
        assert.equal(progress.status, 403)
    })

    it('accepts a period filter and returns a numeric trend', async () => {
        resetRateLimits()
        const student = new Client(env)
        const s = await student.request('/api/demo/session', { method: 'POST', body: { role: 'player' } })
        const studentId = (s.body as { id: string }).id
        await student.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'w' },
        })

        const trainer = new Client(env)
        await trainer.request('/api/demo/session', { method: 'POST', body: { role: 'trainer' } })
        await trainer.request('/api/trainer/students', { method: 'POST', body: { student_id: studentId } })

        const from = new Date(Date.now() - 30 * 86400000).toISOString()
        const to = new Date().toISOString()
        const res = await trainer.request(
            `/api/trainer/students/${studentId}/progress?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        )
        assert.equal(res.status, 200)
        const p = res.body as { improvement_trend: number; games_count: number }
        assert.equal(typeof p.improvement_trend, 'number')
        assert.ok(p.games_count >= 1)
    })

    it('rejects a lone period bound and a reversed range with 400', async () => {
        resetRateLimits()
        const student = new Client(env)
        const s = await student.request('/api/demo/session', { method: 'POST', body: { role: 'player' } })
        const studentId = (s.body as { id: string }).id
        const trainer = new Client(env)
        await trainer.request('/api/demo/session', { method: 'POST', body: { role: 'trainer' } })
        await trainer.request('/api/trainer/students', { method: 'POST', body: { student_id: studentId } })

        const lone = await trainer.request(`/api/trainer/students/${studentId}/progress?from=2026-01-01`)
        assert.equal(lone.status, 400)
        assert.equal((lone.body as { reason: string }).reason, 'missing_period_bound')

        const reversed = await trainer.request(
            `/api/trainer/students/${studentId}/progress?from=2026-02-01&to=2026-01-01`,
        )
        assert.equal(reversed.status, 400)
        assert.equal((reversed.body as { reason: string }).reason, 'invalid_period_range')
    })
})

// ── Phase 7: limits & data integrity ─────────────────────────────

function pgnOfExactSize(size: number): string {
    const head = '[Event "Boundary"]\n\n1. e4 e5 '
    const tail = ' *'
    const fill = size - head.length - tail.length - 2 // two comment braces
    assert.ok(fill >= 0, 'requested size is too small')
    return `${head}{${'x'.repeat(fill)}}${tail}`
}

describe('SCT API — limits & data integrity (D-09, D-11, D-12)', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('accepts a 10 MB−1 PGN and rejects exactly 10 MB with a JSON 413', async () => {
        const c = new Client(env)
        await c.session()

        const tenMb = 10 * 1024 * 1024
        const ok = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: pgnOfExactSize(tenMb - 1), color: 'w' },
        })
        assert.equal(ok.status, 201, '10 MB−1 must be accepted')

        const exact = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: pgnOfExactSize(tenMb), color: 'w' },
        })
        assert.equal(exact.status, 413)
        assert.equal(exact.headers.get('content-type')?.includes('application/json'), true)
        assert.equal((exact.body as { field: string }).field, 'pgn')
        assert.equal((exact.body as { reason: string }).reason, 'max_size_exceeded')
    })

    it('returns 413 JSON above the HTTP body limit (no 500/HTML)', async () => {
        const c = new Client(env)
        await c.session()
        const oversized = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: pgnOfExactSize(11 * 1024 * 1024), color: 'w' },
        })
        assert.equal(oversized.status, 413)
        assert.equal(oversized.headers.get('content-type')?.includes('application/json'), true)
    })

    it('persists and returns the evaluation source for fresh and cached results (D-11)', async () => {
        const c = new Client(env)
        await c.session()
        const fen = '8/8/8/8/8/8/4K3/7k w - - 0 1'

        const fresh = await c.request('/api/positions/analyze', {
            method: 'POST',
            body: { fen },
        })
        assert.equal(fresh.status, 200)
        const freshBody = fresh.body as { cached: boolean; source?: string }
        assert.equal(freshBody.cached, false)
        assert.equal(freshBody.source, 'minimax')

        const cached = await c.request('/api/positions/analyze', {
            method: 'POST',
            body: { fen },
        })
        const cachedBody = cached.body as { cached: boolean; source?: string }
        assert.equal(cachedBody.cached, true)
        assert.equal(cachedBody.source, 'minimax', 'cached response must include the stored source')
    })

    it('cascades game deletion through moves, classifications, puzzles and attempts', async () => {
        const c = new Client(env)
        await c.session()
        const imported = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'b' },
        })
        const gameId = (imported.body as { id: string }).id
        await c.waitForComplete(gameId)

        const puzzle = env.DB.queryFirst<{ id: string; correct_move: string }>(
            `SELECT p.id, p.correct_move
             FROM puzzle p
             JOIN move_classification mc ON mc.id = p.classification_id
             JOIN game_move gm ON gm.id = mc.game_move_id
             WHERE gm.game_id = ? LIMIT 1`,
            gameId,
        )
        assert.ok(puzzle, 'analysis must generate at least one puzzle')
        const attempt = await c.request(`/api/puzzles/${puzzle!.id}/attempt`, {
            method: 'POST',
            body: { answer: puzzle!.correct_move },
        })
        assert.equal(attempt.status, 200)

        const count = (sql: string) => env.DB.queryFirst<{ n: number }>(sql)!.n
        const before = {
            game: count(`SELECT COUNT(*) AS n FROM game WHERE id = '${gameId}'`),
            moves: count(`SELECT COUNT(*) AS n FROM game_move WHERE game_id = '${gameId}'`),
            classifications: count(
                `SELECT COUNT(*) AS n FROM move_classification mc JOIN game_move gm ON gm.id = mc.game_move_id WHERE gm.game_id = '${gameId}'`,
            ),
            puzzles: count(
                `SELECT COUNT(*) AS n FROM puzzle p JOIN move_classification mc ON mc.id = p.classification_id JOIN game_move gm ON gm.id = mc.game_move_id WHERE gm.game_id = '${gameId}'`,
            ),
            attempts: count(
                `SELECT COUNT(*) AS n FROM puzzle_attempt pa JOIN puzzle p ON p.id = pa.puzzle_id JOIN move_classification mc ON mc.id = p.classification_id JOIN game_move gm ON gm.id = mc.game_move_id WHERE gm.game_id = '${gameId}'`,
            ),
        }
        assert.ok(before.moves > 0)
        assert.ok(before.classifications > 0)
        assert.ok(before.puzzles > 0)
        assert.ok(before.attempts > 0)

        env.DB.queryRun('DELETE FROM game WHERE id = ?', gameId)

        assert.equal(count(`SELECT COUNT(*) AS n FROM game WHERE id = '${gameId}'`), 0)
        assert.equal(count(`SELECT COUNT(*) AS n FROM game_move WHERE game_id = '${gameId}'`), 0)
        assert.equal(
            count(`SELECT COUNT(*) AS n FROM move_classification mc JOIN game_move gm ON gm.id = mc.game_move_id WHERE gm.game_id = '${gameId}'`),
            0,
        )
        assert.equal(
            count(`SELECT COUNT(*) AS n FROM puzzle p JOIN move_classification mc ON mc.id = p.classification_id JOIN game_move gm ON gm.id = mc.game_move_id WHERE gm.game_id = '${gameId}'`),
            0,
        )
        assert.equal(
            count(`SELECT COUNT(*) AS n FROM puzzle_attempt pa JOIN puzzle p ON p.id = pa.puzzle_id JOIN move_classification mc ON mc.id = p.classification_id JOIN game_move gm ON gm.id = mc.game_move_id WHERE gm.game_id = '${gameId}'`),
            0,
        )
    })

    it('rebuilds a legacy puzzle table once, preserves owners, and cascades (D-12)', async () => {
        const legacy = new SqliteD1()
        legacy.queryRun('CREATE TABLE users (id TEXT PRIMARY KEY)')
        legacy.queryRun('CREATE TABLE game (id TEXT PRIMARY KEY, owner_id TEXT REFERENCES users(id))')
        legacy.queryRun('CREATE TABLE game_move (id TEXT PRIMARY KEY, game_id TEXT REFERENCES game(id) ON DELETE CASCADE)')
        legacy.queryRun(
            'CREATE TABLE move_classification (id TEXT PRIMARY KEY, game_move_id TEXT REFERENCES game_move(id) ON DELETE CASCADE)',
        )
        legacy.queryRun(`CREATE TABLE puzzle (
            id TEXT PRIMARY KEY,
            classification_id TEXT NOT NULL UNIQUE REFERENCES move_classification(id),
            fen TEXT NOT NULL,
            correct_move TEXT NOT NULL,
            difficulty INTEGER NOT NULL DEFAULT 1,
            created_at INTEGER NOT NULL DEFAULT 0
        )`)
        legacy.queryRun(
            'CREATE TABLE puzzle_attempt (id TEXT PRIMARY KEY, puzzle_id TEXT NOT NULL REFERENCES puzzle(id) ON DELETE CASCADE)',
        )
        legacy.queryRun("INSERT INTO users (id) VALUES ('u1')")
        legacy.queryRun("INSERT INTO game (id, owner_id) VALUES ('g1', 'u1')")
        legacy.queryRun("INSERT INTO game_move (id, game_id) VALUES ('gm1', 'g1')")
        legacy.queryRun("INSERT INTO move_classification (id, game_move_id) VALUES ('mc1', 'gm1')")
        legacy.queryRun(
            "INSERT INTO puzzle (id, classification_id, fen, correct_move) VALUES ('p1', 'mc1', '8/8/8/8/8/8/8/K6k w - - 0 1', 'a1a2')",
        )
        legacy.queryRun("INSERT INTO puzzle_attempt (id, puzzle_id) VALUES ('pa1', 'p1')")

        const db = legacy as unknown as Parameters<typeof migratePuzzleTable>[0]
        assert.equal(await migratePuzzleTable(db), true, 'legacy shape must be rebuilt')
        assert.equal(await migratePuzzleTable(db), false, 'second run must be a no-op')

        const columns = legacy.queryAll<{ name: string }>('PRAGMA table_info(puzzle)')
        const names = new Set(columns.map((x) => x.name))
        assert.ok(names.has('owner_id'))
        assert.ok(names.has('origin'))
        assert.ok(names.has('source_pgn_hash'))

        const fks = legacy.queryAll<{ table: string; on_delete: string }>('PRAGMA foreign_key_list(puzzle)')
        assert.ok(
            fks.some((fk) => fk.table === 'move_classification' && fk.on_delete === 'CASCADE'),
            'classification FK must cascade',
        )

        const migrated = legacy.queryFirst<{ owner_id: string; origin: string }>(
            'SELECT owner_id, origin FROM puzzle WHERE id = ?',
            'p1',
        )
        assert.equal(migrated?.owner_id, 'u1')
        assert.equal(migrated?.origin, 'analysis')

        assert.equal(legacy.queryFirst<{ n: number }>("SELECT COUNT(*) AS n FROM puzzle_attempt WHERE id='pa1' AND puzzle_id='p1'")?.n, 1)
        legacy.queryRun("DELETE FROM move_classification WHERE id = 'mc1'")
        assert.equal(legacy.queryFirst<{ n: number }>('SELECT COUNT(*) AS n FROM puzzle')!.n, 0)
        assert.equal(legacy.queryFirst<{ n: number }>('SELECT COUNT(*) AS n FROM puzzle_attempt')!.n, 0)
        legacy.close()
    })
})

// ── Phase 7b: PGN puzzle books ───────────────────────────────────

const BOOK_PGN = `[Event "Мат у 1: остання горизонталь"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"]
[Theme "back-rank"]

1. Ra8#`

describe('SCT API — PGN puzzle books', () => {
    let env: TestEnv
    before(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('imports a book, dedupes it, and exposes it as a due book puzzle', async () => {
        const c = new Client(env)
        await c.session()

        const first = await c.request('/api/puzzles/import-book', {
            method: 'POST',
            body: { pgn: BOOK_PGN },
        })
        assert.equal(first.status, 200)
        const firstBody = first.body as { imported_count: number; duplicates_count: number; invalid_count: number }
        assert.equal(firstBody.imported_count, 1)
        assert.equal(firstBody.duplicates_count, 0)
        assert.equal(firstBody.invalid_count, 0)

        const again = await c.request('/api/puzzles/import-book', {
            method: 'POST',
            body: { pgn: BOOK_PGN },
        })
        const againBody = again.body as { imported_count: number; duplicates_count: number }
        assert.equal(againBody.imported_count, 0)
        assert.equal(againBody.duplicates_count, 1)

        const due = await c.request('/api/puzzles/due')
        assert.equal(due.status, 200)
        const puzzles = (due.body as { items: Array<{
            id: string
            origin: string
            title: string | null
            theme: string | null
            game_id: string | null
            correct_move?: string
        }> }).items
        const book = puzzles.find((p) => p.origin === 'book')
        assert.ok(book, 'book puzzle must be due')
        assert.equal(book!.title, 'Мат у 1: остання горизонталь')
        assert.equal(book!.theme, 'back-rank')
        assert.equal(book!.game_id, null)
        assert.equal('correct_move' in book!, false, 'book answers must not leak before an attempt')

        const attempt = await c.request(`/api/puzzles/${book!.id}/attempt`, {
            method: 'POST',
            body: { answer: 'a1a8', algorithm: 'leitner' },
        })
        assert.equal(attempt.status, 200)
        const attemptBody = attempt.body as { correct: boolean; correct_move: string }
        assert.equal(attemptBody.correct, true)
        assert.equal(attemptBody.correct_move, 'a1a8')

        const dueAfter = await c.request('/api/puzzles/due')
        const stillDue = ((dueAfter.body as { items: Array<{ id: string }> }).items).some((p) => p.id === book!.id)
        assert.equal(stillDue, false, 'a solved puzzle is scheduled for later, not due now')
    })

    it('rejects a book without FEN positions with 400', async () => {
        const c = new Client(env)
        await c.session()
        const res = await c.request('/api/puzzles/import-book', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE },
        })
        assert.equal(res.status, 400)
        assert.equal((res.body as { reason: string }).reason, 'no_puzzles_found')
    })

    it('denies another user access to a book puzzle with 403', async () => {
        const owner = new Client(env)
        await owner.session()
        await owner.request('/api/puzzles/import-book', { method: 'POST', body: { pgn: BOOK_PGN } })
        const due = await owner.request('/api/puzzles/due')
        const book = ((due.body as { items: Array<{ id: string; origin: string }> }).items).find((p) => p.origin === 'book')
        assert.ok(book)

        const attacker = new Client(env)
        await attacker.session()
        const res = await attacker.request(`/api/puzzles/${book!.id}/attempt`, {
            method: 'POST',
            body: { answer: 'a1a8' },
        })
        assert.equal(res.status, 403)
    })
})
describe('SCT API — full route contracts', () => {
    it('imports two PGN games, lists both, reviews one and reanalyzes it', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const player = new Client(env)
        await player.session()
        const pgn = '[Event "A"]\n\n1. e4 e5 *\n\n[Event "B"]\n\n1. d4 d5 *'
        const batch = await player.request('/api/games/import-batch', {
            method: 'POST', body: { pgn, color: 'w' },
        })
        assert.equal(batch.status, 200)
        const result = batch.body as {
            total_found: number; imported_count: number; games: Array<{ id: string }>
        }
        assert.equal(result.total_found, 2)
        assert.equal(result.imported_count, 2)
        const ids = result.games.map((game) => game.id)
        assert.equal(new Set(ids).size, 2)
        for (const id of ids) {
            assert.equal((await player.waitForComplete(id)).status, 'complete')
        }

        const list = await player.request('/api/games')
        assert.equal(list.status, 200)
        assert.deepEqual(
            ((list.body as { items: Array<{ id: string }> }).items).map((game) => game.id).sort(),
            [...ids].sort(),
        )
        const path = `/api/games/${ids[0]}`
        const detail = await player.request(path)
        assert.equal(detail.status, 200)
        assert.equal((detail.body as { move_count: number }).move_count, 2)
        const status = await player.request(`${path}/status`)
        assert.equal(status.status, 200)
        assert.equal((status.body as { positions_evaluated: number }).positions_evaluated, 3)
        const renewed = await player.request(`${path}/analyze`, { method: 'POST', body: {} })
        assert.equal(renewed.status, 200)
        assert.equal((renewed.body as { status: string }).status, 'complete')

        const repeated = await player.request('/api/games/import-batch', {
            method: 'POST', body: { pgn, color: 'w' },
        })
        assert.equal(repeated.status, 200)
        assert.equal((repeated.body as { duplicates_count: number }).duplicates_count, 2)
        const empty = await player.request('/api/games/import-batch', {
            method: 'POST', body: { pgn: '' },
        })
        assert.equal(empty.status, 400)
    })

    it('links a student using the trainer link alias', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const student = new Client(env)
        const studentId = ((await student.session()).body as { id: string }).id
        const trainer = new Client(env)
        await trainer.request('/api/demo/session', { method: 'POST', body: { role: 'trainer' } })
        const linked = await trainer.request('/api/trainer/link', {
            method: 'POST', body: { student_id: studentId },
        })
        assert.equal(linked.status, 201)
        assert.equal((linked.body as { student_id: string }).student_id, studentId)
        const missing = await trainer.request('/api/trainer/link', { method: 'POST', body: {} })
        assert.equal(missing.status, 400)
        assert.equal((missing.body as { reason: string }).reason, 'missing_student_id')
    })

    it('records SM-2 ratings separately and lists the scheduled book puzzle', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const player = new Client(env)
        await player.session()
        await player.request('/api/puzzles/import-book', { method: 'POST', body: { pgn: BOOK_PGN } })
        const due = await player.request('/api/puzzles/due')
        assert.equal(due.status, 200)
        const [puzzle] = (due.body as { items: Array<{ id: string }> }).items
        assert.ok(puzzle)
        assert.equal('solution_line' in puzzle, false)
        const path = `/api/puzzles/${puzzle.id}/attempt`
        const body = { answer: 'a1a8', algorithm: 'sm2' }
        const answer = await player.request(path, { method: 'POST', body })
        assert.equal(answer.status, 200)
        assert.equal((answer.body as { kind: string }).kind, 'answer')
        const rating = await player.request(path, { method: 'POST', body: { ...body, rating: 'easy' } })
        assert.equal(rating.status, 200)
        assert.equal((rating.body as { kind: string }).kind, 'rating')
        const schedule = await player.request('/api/puzzles/schedule')
        assert.equal(schedule.status, 200)
        const scheduled = schedule.body as { total: number; buckets: Record<string, Array<{ id: string }>> }
        assert.equal(scheduled.total, 1)
        assert.deepEqual(Object.values(scheduled.buckets).flat().map((entry) => entry.id), [puzzle.id])
    })
})

describe('SCT API — PGN setup positions', () => {
    it('classifies a black-to-move setup and returns the position before its blunder', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const board = new Chess()
        for (const san of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5']) board.move(san)
        const parts = board.fen().split(' ')
        parts[5] = '23'
        const fen = parts.join(' ')
        const pgn = `[SetUp "1"]\n[FEN "${fen}"]\n\n23... Nf6 24. Qxf7# 1-0`
        const owner = new Client(env)
        await owner.session()
        const imported = await owner.request('/api/games/import', { method: 'POST', body: { pgn, color: 'b' } })
        assert.equal(imported.status, 201)
        const { id } = imported.body as { id: string }
        assert.equal((await owner.waitForComplete(id)).status, 'complete')
        const review = await owner.request(`/api/games/${id}/moves`)
        assert.equal(review.status, 200)
        const moves = review.body as Array<{ half_move: number; uci: string; category: string; eval_loss: number }>
        assert.deepEqual(moves.map(m => [m.half_move, m.uci]), [[46, 'g8f6'], [47, 'h5f7']])
        assert.equal(moves[0].category, 'blunder')
        assert.ok(moves[0].eval_loss > 200)
        assert.equal(moves[1].eval_loss, 0)
        const puzzles = await owner.request(`/api/games/${id}/puzzles`)
        assert.equal(puzzles.status, 200)
        const list = puzzles.body as Array<{ half_move: number; fen: string }>
        assert.deepEqual(list.map(p => p.half_move), [46])
        assert.equal(list[0].fen, fen.split(' ').slice(0, 4).join(' '))
    })
})


it('disables demo identity creation for a non-local application origin', async () => {
    const env = makeEnv('https://example.invalid')
    try {
        const client = new Client(env)
        const result = await client.request('/api/demo/session', {
            method: 'POST', body: {}, origin: env.APP_ORIGIN,
        })
        assert.equal(result.status, 404)
        assert.equal(env.DB.queryFirst<{ n: number }>('SELECT COUNT(*) AS n FROM users')?.n, 0)
    } finally {
        env.DB.close()
    }
})

it('finishes five parallel imports without a stuck analysis', async () => {
    const env = makeEnv()
    try {
        const owner = new Client(env)
        await owner.session()
        const times = await Promise.all(['e4','d4','c4','Nf3','g3'].map(async move => {
            const start = performance.now()
            const res = await owner.request('/api/games/import', {method:'POST', body:{pgn:`1. ${move} e5`}})
            assert.equal(res.status, 201)
            const end = await owner.waitForComplete((res.body as {id:string}).id, 60_000)
            assert.equal(end.status,'complete')
            return Math.round(performance.now() - start)
        }))
        assert.ok(times.every(ms => ms <= 60_000))
        console.info('five terminal import times (ms)', times)
    } finally { env.DB.close() }
})

describe('SCT API — puzzle bank regression (P0)', () => {
    it('returns puzzle count > 0 in /api/puzzles/due after book import', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()
        const imp = await c.request('/api/puzzles/import-book', { method: 'POST', body: { pgn: BOOK_PGN } })
        assert.equal(imp.status, 200)
        const due = await c.request('/api/puzzles/due')
        assert.equal(due.status, 200)
        const dueItems = (due.body as { items: unknown[] }).items
        assert.ok(Array.isArray(dueItems) && dueItems.length > 0)
    })

    it('omits correct_move from GET /api/puzzles/due', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()
        await c.request('/api/puzzles/import-book', { method: 'POST', body: { pgn: BOOK_PGN } })
        const due = await c.request('/api/puzzles/due')
        assert.equal(due.status, 200)
        const list = (due.body as { items: Array<Record<string, unknown>> }).items
        assert.ok(list.length > 0)
        for (const item of list) {
            assert.equal('correct_move' in item, false)
        }
    })

    it('rejects a cross-user puzzle attempt with 403', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const owner = new Client(env)
        await owner.session()
        await owner.request('/api/puzzles/import-book', { method: 'POST', body: { pgn: BOOK_PGN } })
        const due = await owner.request('/api/puzzles/due')
        const [puzzle] = (due.body as { items: Array<{ id: string }> }).items
        assert.ok(puzzle)

        const other = new Client(env)
        await other.session()
        const res = await other.request(`/api/puzzles/${puzzle.id}/attempt`, {
            method: 'POST',
            body: { answer: 'a1a8' },
        })
        assert.equal(res.status, 403)
    })
})

describe('SCT API — boundary & batch validation (Hydrogen 6)', () => {
    it('rejects import-book with >2000 puzzles with 400/413', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()
        const bigBook = Array.from({ length: 2001 }, () => BOOK_PGN).join('\n\n')
        const res = await c.request('/api/puzzles/import-book', {
            method: 'POST',
            body: { pgn: bigBook },
        })
        assert.ok(res.status === 400 || res.status === 413, `expected 400 or 413, got ${res.status}`)
    })

    it('accepts a valid FEN of exactly 255 characters', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()
        const prefix = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 '
        const fen255 = prefix + '1'.padEnd(255 - prefix.length, '0')
        assert.equal(fen255.length, 255)
        const res = await c.request('/api/positions/analyze', {
            method: 'POST',
            body: { fen: fen255 },
        })
        assert.equal(res.status, 200)
    })

    it('rejects a FEN of 256 characters with 400', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()
        const prefix = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 '
        const fen256 = prefix + '1'.padEnd(256 - prefix.length, '0')
        assert.equal(fen256.length, 256)
        const res = await c.request('/api/positions/analyze', {
            method: 'POST',
            body: { fen: fen256 },
        })
        assert.equal(res.status, 400)
        assert.equal((res.body as { reason: string }).reason, 'max_length_exceeded')
    })

    it('imports a batch of 3 games containing 1 duplicate', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()
        const pgn = '[Event "G1"]\n\n1. e4 e5 *\n\n[Event "G2"]\n\n1. d4 d5 *\n\n[Event "G1"]\n\n1. e4 e5 *'
        const res = await c.request('/api/games/import-batch', {
            method: 'POST',
            body: { pgn, color: 'w' },
        })
        assert.equal(res.status, 200)
        const body = res.body as { total_found: number; imported_count: number; duplicates_count: number }
        assert.equal(body.total_found, 3)
        assert.equal(body.imported_count, 2)
        assert.equal(body.duplicates_count, 1)
    })
})

describe('SCT API — pagination (P1)', () => {
    it('GET /api/games returns {items, total, limit, offset} envelope', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()
        await c.request('/api/games/import', { method: 'POST', body: { pgn: '1. e4 e5 *', color: 'w' } })
        await c.request('/api/games/import', { method: 'POST', body: { pgn: '1. d4 d5 *', color: 'w' } })
        await c.request('/api/games/import', { method: 'POST', body: { pgn: '1. c4 e5 *', color: 'w' } })

        const all = await c.request('/api/games')
        assert.equal(all.status, 200)
        const allBody = all.body as { items: unknown[]; total: number; limit: number; offset: number }
        assert.equal(allBody.total, 3)
        assert.equal(allBody.items.length, 3)
        assert.equal(allBody.offset, 0)
        assert.ok(allBody.limit > 0)

        const page1 = await c.request('/api/games?limit=2&offset=0')
        const p1 = page1.body as { items: unknown[]; total: number; limit: number; offset: number }
        assert.equal(p1.items.length, 2)
        assert.equal(p1.total, 3)
        assert.equal(p1.limit, 2)
        assert.equal(p1.offset, 0)

        const page2 = await c.request('/api/games?limit=2&offset=2')
        const p2 = page2.body as { items: unknown[]; total: number }
        assert.equal(p2.items.length, 1)
        assert.equal(p2.total, 3)
    })

    it('GET /api/puzzles/due returns {items, total, limit, offset} envelope', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()
        await c.request('/api/puzzles/import-book', { method: 'POST', body: { pgn: BOOK_PGN } })

        const all = await c.request('/api/puzzles/due')
        assert.equal(all.status, 200)
        const allBody = all.body as { items: unknown[]; total: number; limit: number; offset: number }
        assert.ok(allBody.total >= 1)
        assert.equal(allBody.items.length, allBody.total)
        assert.equal(allBody.offset, 0)
        assert.ok(allBody.limit > 0)

        const page = await c.request('/api/puzzles/due?limit=1&offset=0')
        const p = page.body as { items: unknown[]; total: number; limit: number; offset: number }
        assert.equal(p.items.length, 1)
        assert.equal(p.total, allBody.total)
        assert.equal(p.limit, 1)
    })

    it('clamps limit to [1, 200] and offset to [0, ∞)', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        await c.session()

        const neg = await c.request('/api/games?limit=-5&offset=-1')
        const negBody = neg.body as { limit: number; offset: number }
        assert.equal(negBody.limit, 1)
        assert.equal(negBody.offset, 0)

        const big = await c.request('/api/games?limit=9999')
        const bigBody = big.body as { limit: number }
        assert.equal(bigBody.limit, 200)
    })
})


describe('SCT API — rate limiting (P1)', () => {
    let env: TestEnv
    beforeEach(() => {
        env = makeEnv()
        resetRateLimits()
    })
    after(() => env.DB.close())

    it('returns 429 after exceeding the demo session rate limit (20/min)', async () => {
        const c = new Client(env)
        // Demo session limit = 20/min. Fire 21 requests.
        for (let i = 0; i < 20; i++) {
            const res = await c.request('/api/demo/session', { method: 'POST', body: { role: 'player' } })
            assert.equal(res.status, 200, `request ${i + 1} should succeed`)
        }
        const limited = await c.request('/api/demo/session', { method: 'POST', body: { role: 'player' } })
        assert.equal(limited.status, 429)
        const body = limited.body as { reason: string; retry_after_ms: number }
        assert.equal(body.reason, 'rate_limit_exceeded')
        assert.ok(body.retry_after_ms > 0)
        assert.ok(limited.headers.get('retry-after'))
    })

    it('returns 429 after exceeding the import rate limit (10/min)', async () => {
        const c = new Client(env)
        await c.session()
        // Fire 10 imports, then 11th should be rate limited.
        for (let i = 0; i < 10; i++) {
            await c.request('/api/games/import', {
                method: 'POST',
                body: { pgn: `1. e4 e5 ${i}. Nf3 *`, color: 'w' },
            })
        }
        const limited = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: '1. e4 e5 99. Nf3 *', color: 'w' },
        })
        assert.equal(limited.status, 429)
    })

    it('does not rate-limit GET requests', async () => {
        const c = new Client(env)
        await c.session()
        // GET /api/games should never be limited
        for (let i = 0; i < 15; i++) {
            const res = await c.request('/api/games')
            assert.equal(res.status, 200)
        }
    })
})


describe('SCT API — admin audit log (P1)', () => {
    let env: TestEnv
    beforeEach(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('denies player and trainer with 403 and logs the denial', async () => {
        const player = new Client(env)
        await player.session()
        const pRes = await player.request('/api/admin/audit-log')
        assert.equal(pRes.status, 403)
        assert.equal((pRes.body as { reason: string }).reason, 'admin_role_required')

        const trainer = new Client(env)
        await trainer.request('/api/demo/session', { method: 'POST', body: { role: 'trainer' } })
        const tRes = await trainer.request('/api/admin/audit-log')
        assert.equal(tRes.status, 403)
    })

    it('returns last 100 denial rows for admin as JSON and CSV', async () => {
        const player = new Client(env)
        await player.session()
        await player.request('/api/admin/audit-log') // triggers denial log entry

        const admin = new Client(env)
        await admin.request('/api/demo/session', { method: 'POST', body: { role: 'admin' } })

        const jsonRes = await admin.request('/api/admin/audit-log?limit=100')
        assert.equal(jsonRes.status, 200)
        const jsonBody = jsonRes.body as { items: Array<{ resource: string; reason: string }>; total: number }
        assert.ok(jsonBody.total >= 1)
        assert.equal(jsonBody.items[0].resource, '/api/admin/audit-log')
        assert.equal(jsonBody.items[0].reason, 'admin_role_required')

        const csvRes = await admin.request('/api/admin/audit-log?limit=100&format=csv')
        assert.equal(csvRes.status, 200)
        assert.ok(csvRes.headers.get('content-type')?.includes('text/csv'))
        const csvText = csvRes.body as string
        assert.ok(csvText.startsWith('id,user_id,user_name,resource,reason,attempted_at\n'))
        assert.ok(csvText.includes('admin_role_required'))
    })
})


describe('SCT API — JSON error states (P1)', () => {
    let env: TestEnv
    beforeEach(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('returns JSON 400 (no HTML) on malformed JSON for import/analyze/book endpoints', async () => {
        const c = new Client(env)
        await c.session()

        for (const path of [
            '/api/games/import',
            '/api/games/import-batch',
            '/api/positions/analyze',
            '/api/puzzles/import-book',
        ]) {
            const res = await c.request(path, {
                method: 'POST',
                rawBody: '{bad json',
                contentType: 'application/json',
            })
            assert.equal(res.status, 400, `${path} must return 400`)
            assert.ok(res.headers.get('content-type')?.includes('application/json'), `${path} must return JSON`)
            assert.ok(typeof (res.body as { error?: string }).error === 'string')
        }
    })

    it('returns JSON 500 (no HTML) when an unexpected DB error occurs', async () => {
        const c = new Client(env)
        await c.session()
        // Close DB to force an unexpected error inside the route handler
        env.DB.close()

        const res = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'w' },
        })
        assert.equal(res.status, 500)
        assert.ok(res.headers.get('content-type')?.includes('application/json'))
        assert.ok(typeof (res.body as { error?: string }).error === 'string')
        // Reopen a fresh DB so after() close() is safe
        env = makeEnv()
    })
})


describe('SCT API — multi-move puzzles & mistake explanations (SuperGoal 2)', () => {
    let env: TestEnv
    beforeEach(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('steps through a 3-ply book puzzle and only schedules on final ply', async () => {
        const c = new Client(env)
        await c.session()
        const multiBook = [
            '[Event "Multi-move drill"]',
            '[SetUp "1"]',
            '[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]',
            '',
            '1. e4 e5 2. Nf3 *',
        ].join('\n')

        const imp = await c.request('/api/puzzles/import-book', { method: 'POST', body: { pgn: multiBook } })
        assert.equal(imp.status, 200)

        const due = await c.request('/api/puzzles/due')
        const puzzle = (due.body as { items: Array<{ id: string }> }).items[0]
        assert.ok(puzzle)

        // Ply 0: e2e4 -> opponent plays e7e5, not yet completed
        const step1 = await c.request(`/api/puzzles/${puzzle.id}/attempt`, {
            method: 'POST',
            body: { answer: 'e2e4', ply: 0, algorithm: 'leitner' },
        })
        assert.equal(step1.status, 200)
        const b1 = step1.body as {
            correct: boolean
            completed: boolean
            opponent_move: string
            next_ply: number
            next_fen: string
        }
        assert.equal(b1.correct, true)
        assert.equal(b1.completed, false)
        assert.equal(b1.opponent_move, 'e7e5')
        assert.equal(b1.next_ply, 2)
        assert.ok(b1.next_fen.includes('4p3'))

        // Ply 2: g1f3 -> completed + scheduled
        const step2 = await c.request(`/api/puzzles/${puzzle.id}/attempt`, {
            method: 'POST',
            body: { answer: 'g1f3', ply: 2, algorithm: 'leitner' },
        })
        assert.equal(step2.status, 200)
        const b2 = step2.body as { correct: boolean; completed: boolean; next_review_at: number }
        assert.equal(b2.correct, true)
        assert.equal(b2.completed, true)
        assert.ok(b2.next_review_at > Date.now())
    })

    it('includes Ukrainian tactical explanation on blunder/mistake moves', async () => {
        const c = new Client(env)
        await c.session()
        const imp = await c.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'b' },
        })
        assert.equal(imp.status, 201)
        const gameId = (imp.body as { id: string }).id
        await c.waitForComplete(gameId)

        const movesRes = await c.request(`/api/games/${gameId}/moves`)
        assert.equal(movesRes.status, 200)
        const moves = movesRes.body as Array<{ category?: string; explanation?: string | null }>
        const blunder = moves.find((m) => m.category === 'blunder' || m.category === 'mistake')
        assert.ok(blunder, 'expected at least one blunder or mistake')
        assert.ok(
            typeof blunder.explanation === 'string' && blunder.explanation.includes('втрата'),
            `expected Ukrainian explanation, got: ${blunder.explanation}`,
        )
    })
})


describe('SCT API — 1000-game pagination benchmark (Task 1)', () => {
    it('serves GET /api/games?limit=50&offset=0 over 1000 games in <= 200 ms', async (t) => {
        const env = makeEnv()
        t.after(() => env.DB.close())
        const c = new Client(env)
        const s = await c.session()
        const ownerId = (s.body as { id: string }).id

        const now = Date.now()
        const stmts: D1PreparedStatement[] = []
        for (let i = 0; i < 1000; i++) {
            stmts.push(
                env.DB.prepare(
                    'INSERT INTO game (id, owner_id, pgn, owner_color, status, move_count, pgn_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                ).bind(`g_${i}`, ownerId, '1. e4 e5 *', 'w', 'complete', 2, `hash_${i}`, now - i),
            )
        }
        for (let i = 0; i < stmts.length; i += 100) {
            await env.DB.batch(stmts.slice(i, i + 100))
        }

        const start = performance.now()
        const res = await c.request('/api/games?limit=50&offset=0')
        const elapsedMs = performance.now() - start

        assert.equal(res.status, 200)
        const body = res.body as { items: unknown[]; total: number; limit: number; offset: number }
        assert.equal(body.total, 1000)
        assert.equal(body.items.length, 50)
        assert.equal(body.limit, 50)
        assert.equal(body.offset, 0)
        assert.ok(elapsedMs <= 200, `1000-game paginated query took ${elapsedMs.toFixed(1)}ms (> 200ms)`)
    })
})


describe('SCT API — DELETE game, puzzle origin/theme filter, admin metrics', () => {
    let env: TestEnv
    beforeEach(() => {
        env = makeEnv()
    })
    after(() => env.DB.close())

    it('DELETE /api/games/:id deletes own game (cascading) and conceals foreign game with 404', async () => {
        const owner = new Client(env)
        await owner.session()
        const imp = await owner.request('/api/games/import', {
            method: 'POST',
            body: { pgn: SCHOLARS_MATE, color: 'b' },
        })
        const gameId = (imp.body as { id: string }).id
        await owner.waitForComplete(gameId)

        const other = new Client(env)
        await other.session()
        const denied = await other.request(`/api/games/${gameId}`, { method: 'DELETE' })
        assert.equal(denied.status, 404)

        const deleted = await owner.request(`/api/games/${gameId}`, { method: 'DELETE' })
        assert.equal(deleted.status, 200)
        assert.equal((deleted.body as { deleted: boolean }).deleted, true)

        const after = await owner.request(`/api/games/${gameId}`)
        assert.equal(after.status, 404)
    })

    it('GET /api/puzzles/due filters by origin and theme', async () => {
        const c = new Client(env)
        await c.session()
        await c.request('/api/puzzles/import-book', { method: 'POST', body: { pgn: BOOK_PGN } })
        await c.request('/api/games/import', { method: 'POST', body: { pgn: SCHOLARS_MATE, color: 'b' } })

        const bookOnly = await c.request('/api/puzzles/due?origin=book&theme=back-rank')
        assert.equal(bookOnly.status, 200)
        const bItems = (bookOnly.body as { items: Array<{ origin: string; theme: string }> }).items
        assert.equal(bItems.length, 1)
        assert.equal(bItems[0].origin, 'book')
        assert.equal(bItems[0].theme, 'back-rank')

        const noMatch = await c.request('/api/puzzles/due?origin=book&theme=nonexistent')
        assert.equal((noMatch.body as { items: unknown[] }).items.length, 0)
    })

    it('GET /api/admin/metrics denies player (403) and returns counts for admin', async () => {
        const player = new Client(env)
        await player.session()
        const denied = await player.request('/api/admin/metrics')
        assert.equal(denied.status, 403)

        const admin = new Client(env)
        await admin.request('/api/demo/session', { method: 'POST', body: { role: 'admin' } })
        const res = await admin.request('/api/admin/metrics')
        assert.equal(res.status, 200)
        const body = res.body as { users: number; games: number; puzzles: number; positions: number; denials: number; eval_sources: unknown[] }
        assert.ok(body.users >= 2)
        assert.ok(Array.isArray(body.eval_sources))
    })
})
