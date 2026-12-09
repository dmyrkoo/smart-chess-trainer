import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { computeMetrics, LICHESS_TO_SCT, SCT_THEMES, mapLichessThemes } from '../scripts/bench-q09-themes.mjs'
import { THEME_UA } from '../src/shared/tactics.ts'

describe('Q-09 theme agreement benchmark (mechanics only)', () => {
  it('maps Lichess motifs onto existing SCT themes', () => {
    assert.deepEqual(mapLichessThemes(['discoveredCheck', 'discoveredAttack', 'mateIn1', 'mateIn2', 'mate', 'endgame']), [
      'mate',
      'discovered',
    ])
    assert.deepEqual(mapLichessThemes(['hangingPiece', 'backRankMate', 'promotion', 'fork', 'pin', 'skewer']), [
      'back-rank',
      'fork',
      'pin',
      'skewer',
      'hanging',
      'promotion',
    ])
    assert.deepEqual(mapLichessThemes(['endgame', 'middlegame', 'mateIn3', 'crushing']), [])
    for (const theme of Object.values(LICHESS_TO_SCT)) {
      assert.ok(SCT_THEMES.includes(theme), `unknown SCT theme ${theme}`)
      assert.ok(THEME_UA[theme], `missing UA label for ${theme}`)
    }
    assert.equal(LICHESS_TO_SCT.mateIn3, undefined)
  })

  it('counts TP/FP/FN, micro averages, exact matches and neutral puzzles', () => {
    const records = [
      { lichess: ['fork'], sct: ['fork'] },
      { lichess: ['pin'], sct: ['fork'] },
      { lichess: ['mateIn2', 'backRankMate'], sct: ['mate'] },
      { lichess: ['endgame', 'crushing'], sct: ['hanging'] },
    ]
    const metrics = computeMetrics(records)

    assert.equal(metrics.total, 4)
    assert.equal(metrics.neutral, 1)
    assert.equal(metrics.evaluated, 3)

    // Row 1: fork TP. Row 2: fork FP, pin FN. Row 4 (neutral) must not add FP.
    assert.deepEqual(metrics.byTheme.fork, { tp: 1, fp: 1, fn: 0, precision: 0.5, recall: 1, f1: 0.6667 })
    assert.deepEqual(metrics.byTheme.pin, { tp: 0, fp: 0, fn: 1, precision: null, recall: 0, f1: null })
    assert.deepEqual(metrics.byTheme.mate, { tp: 1, fp: 0, fn: 0, precision: 1, recall: 1, f1: 1 })
    assert.deepEqual(metrics.byTheme['back-rank'], { tp: 0, fp: 0, fn: 1, precision: null, recall: 0, f1: null })
    assert.deepEqual(metrics.byTheme.hanging, { tp: 0, fp: 0, fn: 0, precision: null, recall: null, f1: null })

    assert.deepEqual(metrics.micro, { tp: 2, fp: 1, fn: 2, precision: 0.6667, recall: 0.5, f1: 0.5714 })
    assert.deepEqual(metrics.exact, { matches: 1, pct: 33.3 })
    assert.deepEqual(metrics.overlap, { matches: 2, pct: 66.7 })
  })
})
