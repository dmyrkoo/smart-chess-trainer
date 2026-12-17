import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  cosine,
  describeProfile,
  DIMS,
  intraListDiversity,
  phaseOfFen,
  recommend,
  targetDifficulty,
  temporalHitRate,
  themeCoverage,
  topThemes,
  userVector,
  type ProfileError,
  type RecItem,
} from '../src/shared/recommender.ts'
import { app, resetRateLimits } from '../src/worker/index.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const ORIGIN = 'http://127.0.0.1:5184'

const err = (missed: string, allowed = 'quiet', category = 'blunder', phase: ProfileError['phase'] = 'middlegame', played_at?: number): ProfileError =>
  ({ category, phase, missed_theme: missed, allowed_theme: allowed, played_at })

const item = (id: string, theme: string | null, extra: Partial<RecItem> = {}): RecItem =>
  ({ id, kind: 'puzzle', title: id, theme, phase: 'middlegame', difficulty: 2, history: 0, ...extra })

describe('Profile vectors', () => {
  it('weights errors by severity, missed motifs above allowed ones', () => {
    const v = userVector([err('fork', 'pin', 'blunder'), err('fork', 'quiet', 'inaccuracy')])
    const at = (d: string) => v[DIMS.indexOf(d as (typeof DIMS)[number])]
    assert.equal(at('fork'), 3 + 1)
    assert.equal(at('pin'), 3 * 0.7)
    assert.equal(at('middlegame'), (3 + 1) * 0.5)
    assert.equal(at('mate'), 0)
  })

  it('describes the profile with Ukrainian labels, strongest = 1', () => {
    const d = describeProfile(userVector([err('fork'), err('fork'), err('pin')]))
    assert.equal(d[0].dim, 'fork')
    assert.equal(d[0].weight, 1)
    assert.equal(d[0].label, 'Виделка')
    assert.deepEqual(describeProfile(userVector([])), [])
  })

  it('computes cosine similarity', () => {
    assert.equal(cosine([1, 0], [1, 0]), 1)
    assert.equal(cosine([1, 0], [0, 1]), 0)
    assert.equal(cosine([0, 0], [1, 1]), 0)
  })

  it('derives the phase of a puzzle position from material', () => {
    assert.equal(phaseOfFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -'), 'opening')
    assert.equal(phaseOfFen('1K1k4/1P6/8/8/8/8/r7/2R5 w - -'), 'endgame')
    assert.equal(phaseOfFen('r1bq1rk1/ppp2ppp/2n2n2/3p4/3P4/2N2N2/PP3PPP/R1BQ1RK1 w - -'), 'middlegame')
  })
})

describe('Ranking with novelty, difficulty fit and MMR', () => {
  const profile = userVector([err('fork'), err('fork'), err('fork'), err('pin')])
  const catalogue = [
    item('fork1', 'fork'), item('fork2', 'fork'), item('fork3', 'fork'),
    item('pin1', 'pin'), item('mate1', 'mate'), item('quiet1', null),
  ]

  it('puts the strongest motif first and skips items with no overlap', () => {
    const recs = recommend(profile, catalogue, { k: 6 })
    assert.equal(recs[0].item.theme, 'fork')
    assert.deepEqual(recs[0].reasons, ['Виделка', 'Мітельшпіль'])
    assert.ok(recs.every((r) => r.score > 0))
  })

  it('MMR (λ = 0.5) mixes in other motifs; pure relevance (λ = 1) does not', () => {
    const relevance = recommend(profile, catalogue, { k: 3, lambda: 1 }).map((r) => r.item.theme)
    assert.deepEqual(relevance, ['fork', 'fork', 'fork'])
    const mmr = recommend(profile, catalogue, { k: 3 }).map((r) => r.item.theme)
    assert.ok(mmr.includes('pin'), JSON.stringify(mmr))
  })

  it('demotes solved items, brings back failed ones and prefers the target difficulty', () => {
    const solved = recommend(profile, [item('a', 'fork', { history: 1 }), item('b', 'fork')], { k: 2, lambda: 1 })
    assert.equal(solved[0].item.id, 'b')
    const failed = recommend(profile, [item('a', 'fork'), item('b', 'fork', { history: -1 })], { k: 2, lambda: 1 })
    assert.equal(failed[0].item.id, 'b')
    const byLevel = recommend(profile, [item('easy', 'fork', { difficulty: 1 }), item('hard', 'fork', { difficulty: 4 })], { k: 2, lambda: 1, targetDifficulty: 4 })
    assert.equal(byLevel[0].item.id, 'hard')
    assert.equal(targetDifficulty(9, 1), 4)
    assert.equal(targetDifficulty(1, 9), 1)
    assert.equal(targetDifficulty(1, 1), 2) // too few attempts: middle
  })
})

describe('Offline evaluation', () => {
  it('measures intra-list diversity and theme coverage', () => {
    const profile = userVector([err('fork'), err('pin')])
    const same = recommend(profile, [item('a', 'fork'), item('b', 'fork')], { k: 2, lambda: 1 })
    assert.equal(intraListDiversity(same), 0)
    const mixed = recommend(profile, [item('a', 'fork'), item('b', 'pin')], { k: 2 })
    assert.ok(intraListDiversity(mixed) > 0)
    assert.equal(themeCoverage(mixed, [item('a', 'fork'), item('b', 'pin'), item('c', 'mate'), item('d', 'skewer')]), 0.5)
  })

  it('temporal hold-out: the earlier profile predicts later motifs better than chance', () => {
    const t0 = Date.UTC(2026, 10, 1)
    const day = 86_400_000
    const errors: ProfileError[] = []
    for (let i = 0; i < 20; i++) errors.push(err(i % 4 === 0 ? 'pin' : 'fork', 'quiet', 'blunder', 'middlegame', t0 + i * day))
    const res = temporalHitRate(errors, 3)!
    assert.equal(res.train, 10)
    assert.equal(res.test, 10)
    assert.equal(res.hit_rate, 1)
    assert.equal(res.baseline, 0.375)
    assert.deepEqual(topThemes(userVector(errors), 2), ['fork', 'pin'])
    assert.equal(temporalHitRate(errors.slice(0, 5)), null) // too little data
  })
})

describe('Recommendations API', () => {
  it('builds the profile from own errors and ranks the matching puzzle without leaking its answer', async () => {
    resetRateLimits()
    const db = new SqliteD1()
    const pending: Promise<unknown>[] = []
    let cookie = ''
    const request = async (path: string, body?: unknown) => {
      const res = await app.request(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Cookie: cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      }, { APP_ORIGIN: ORIGIN, DB: db, EVAL_MODE: 'static' }, {
        waitUntil: (p: Promise<unknown>) => pending.push(p),
        passThroughOnException() {},
        props: {},
      })
      const c = res.headers.get('set-cookie')
      if (c) cookie = c.split(';')[0]
      return { status: res.status, body: await res.json() as Record<string, any> }
    }
    try {
      await request('/api/session', {})
      const empty = await request('/api/recommendations')
      assert.equal(empty.body.errors, 0)
      assert.deepEqual(empty.body.profile, [])

      await request('/api/games/import', { pgn: '1. e4 d5 2. Qg4 Nf6', color: 'b' })
      await Promise.all(pending)
      const r = await request('/api/recommendations?k=5')
      assert.equal(r.status, 200)
      assert.ok(r.body.errors >= 1)
      assert.equal(r.body.profile[0].dim, 'hanging', JSON.stringify(r.body.profile))
      const puzzle = r.body.items.find((x: any) => x.item.kind === 'puzzle')
      assert.ok(puzzle, JSON.stringify(r.body.items))
      assert.equal(puzzle.item.theme, 'hanging')
      assert.ok(!('correct_move' in puzzle.item) && !('correct_move' in puzzle))
      assert.ok(typeof r.body.metrics.diversity === 'number')
      assert.equal(r.body.metrics.temporal, null) // one game: not enough for a hold-out

      const forYou = await request('/api/puzzles/due?for_you=1')
      assert.equal(forYou.body.items[0].id, puzzle.item.id)
      assert.ok(!('correct_move' in forYou.body.items[0]))

      const stranger = await (async () => {
        cookie = ''
        await request('/api/session', {})
        return request('/api/recommendations')
      })()
      assert.equal(stranger.body.errors, 0, 'profiles are per player')
    } finally {
      db.close()
    }
  })
})
