import { normalizeFen } from '../src/worker/types.ts'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  ecoFamily,
  ecoFromPgn,
  isTimeTrouble,
  parseClock,
  timeControlBaseMs,
  timeTroubleThresholdMs,
} from '../src/shared/pgn-meta.ts'
import { detectEcoOpening } from '../src/shared/eco.ts'
import {
  calculateNextReview,
  calculateSM2,
  categorizeScheduleBucket,
  MS_PER_DAY,
} from '../src/shared/repetition.ts'
import { parsePuzzleBook } from '../src/shared/puzzle-book.ts'
import { parsePgnHeaders, splitMultiPgn } from '../src/shared/pgn-parser.ts'

// Edge cases for shared pure modules. Expectations mirror current behavior;
// `NOTE: possibly a bug` marks places that may deserve a fix.

const NOW = 1_700_000_000_000

describe('parseClock edge cases', () => {
  it('parses a zero clock as 0, not null', () => {
    assert.equal(parseClock('[%clk 0:00:00]'), 0)
  })

  it('parses fractional seconds and hours above 9', () => {
    assert.equal(parseClock('[%clk 1:02:03.4]'), 3_723_400)
    assert.equal(parseClock('[%clk 12:34:56]'), 45_296_000)
  })

  it('uses the first clock when a comment contains several', () => {
    assert.equal(parseClock('[%clk 0:01:00] [%clk 0:02:00]'), 60_000)
  })

  it('returns null for missing, empty, garbage and null input', () => {
    assert.equal(parseClock(undefined), null)
    assert.equal(parseClock(null), null)
    assert.equal(parseClock(''), null)
    assert.equal(parseClock('no clock here'), null)
    assert.equal(parseClock('[%clk 0:1]'), null)
  })
})

describe('timeControlBaseMs edge cases', () => {
  it('reads seconds and ignores the increment', () => {
    assert.equal(timeControlBaseMs('[TimeControl "300+3"]'), 300_000)
    assert.equal(timeControlBaseMs('[TimeControl "0+1"]'), 0)
  })

  it('returns null for correspondence, daily and a missing tag', () => {
    assert.equal(timeControlBaseMs('[TimeControl "-"]'), null)
    assert.equal(timeControlBaseMs('[TimeControl "1/86400"]'), null)
    assert.equal(timeControlBaseMs('[Event "No clock"]'), null)
  })
})

describe('isTimeTrouble edge cases', () => {
  it('treats the threshold itself as safe', () => {
    const base = 180_000 // threshold 27 000
    assert.equal(isTimeTrouble(26_999, base), true)
    assert.equal(isTimeTrouble(27_000, base), false)
    assert.equal(isTimeTrouble(27_001, base), false)
  })

  it('handles null arguments and a zero base time', () => {
    assert.equal(isTimeTrouble(null, 180_000), false)
    assert.equal(isTimeTrouble(undefined, 180_000), false)
    assert.equal(isTimeTrouble(29_999, null), true) // null base -> 30 s cap
    assert.equal(isTimeTrouble(30_000, null), false)
    assert.equal(isTimeTrouble(null, null), false)
    assert.equal(timeTroubleThresholdMs(0), 30_000) // 0 is falsy -> default cap
  })
})

describe('ECO tags edge cases', () => {
  it('reads A00 and E99 boundary tags', () => {
    assert.equal(ecoFromPgn('[ECO "A00"]'), 'A00')
    assert.equal(ecoFromPgn('[ECO "E99"]'), 'E99')
  })

  it('rejects unknown and short codes, normalizes lowercase', () => {
    assert.equal(ecoFromPgn('[ECO "F00"]'), null)
    assert.equal(ecoFromPgn('[ECO "C5"]'), null)
    assert.equal(ecoFromPgn('[ECO "?"]'), null)
    assert.equal(ecoFromPgn('[ECO "b12"]'), 'B12')
  })

  it('maps family boundaries A00 and E99', () => {
    assert.deepEqual(ecoFamily('A00'), { eco: 'A00', name: 'Нерегулярний дебют' })
    assert.deepEqual(ecoFamily('E99'), { eco: 'E60–E99', name: 'Староіндійський захист' })
  })

  it('returns null for codes outside the A–E range or malformed', () => {
    assert.equal(ecoFamily('F00'), null)
    assert.equal(ecoFamily('C5'), null)
    assert.equal(ecoFamily('b12'), null)
  })
})

describe('detectEcoOpening edge cases', () => {
  it('returns null for an empty or one-move line', () => {
    assert.equal(detectEcoOpening([]), null)
    assert.equal(detectEcoOpening(['e4']), null)
  })

  it('matches the longest known prefix', () => {
    assert.equal(detectEcoOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])?.code, 'C50')
    assert.equal(detectEcoOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'])?.code, 'C55')
  })

  it('accepts castling, captures and stripped annotations', () => {
    assert.equal(detectEcoOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'])?.code, 'C50')
    assert.equal(detectEcoOpening(['e4', 'd5', 'exd5'])?.code, 'B01')
    assert.equal(detectEcoOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6!?'])?.code, 'C70')
  })

  it('strips the check suffix from a promotion move', () => {
    const najdorf = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']
    assert.equal(detectEcoOpening([...najdorf, 'e8=Q+'])?.code, 'B90')
  })

  it('does not recognise transpositions', () => {
    // NOTE: possibly a limitation — only literal prefixes are matched.
    assert.equal(detectEcoOpening(['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'])?.code, 'E20')
    assert.equal(detectEcoOpening(['c4', 'e6', 'Nc3', 'Nf6', 'd4', 'Bb4'])?.code, 'A10')
  })
})

describe('calculateSM2 edge cases', () => {
  it('handles all four ratings on the first review', () => {
    const first = { repetitions: 0, easeFactor: 2.5, intervalDays: 0 }

    const again = calculateSM2('again', first, NOW)
    assert.deepEqual(again, {
      repetitions: 0,
      easeFactor: 1.96,
      intervalDays: 1,
      nextReviewAt: NOW + MS_PER_DAY,
    })

    const hard = calculateSM2('hard', first, NOW)
    assert.deepEqual(hard, {
      repetitions: 1,
      easeFactor: 2.36,
      intervalDays: 1,
      nextReviewAt: NOW + MS_PER_DAY,
    })

    const good = calculateSM2('good', first, NOW)
    assert.deepEqual(good, {
      repetitions: 1,
      easeFactor: 2.5,
      intervalDays: 1,
      nextReviewAt: NOW + MS_PER_DAY,
    })

    const easy = calculateSM2('easy', first, NOW)
    assert.deepEqual(easy, {
      repetitions: 1,
      easeFactor: 2.6,
      intervalDays: 1,
      nextReviewAt: NOW + MS_PER_DAY,
    })
  })

  it('never drops the ease factor below 1.3 after repeated failures', () => {
    let state = { repetitions: 0, easeFactor: 2.5, intervalDays: 0 }
    for (let i = 0; i < 10; i++) {
      const res = calculateSM2('again', state, NOW)
      assert.ok(res.easeFactor >= 1.3, `EF dropped to ${res.easeFactor} on step ${i}`)
      state = res
    }
    assert.equal(state.easeFactor, 1.3)
  })

  it('grows the interval monotonically for a series of good answers', () => {
    let state = { repetitions: 0, easeFactor: 2.5, intervalDays: 0 }
    const intervals: number[] = []
    for (let i = 0; i < 5; i++) {
      const res = calculateSM2('good', state, NOW)
      intervals.push(res.intervalDays)
      state = res
    }
    assert.deepEqual(intervals, [1, 6, 15, 38, 95])
    for (let i = 1; i < intervals.length; i++) {
      assert.ok(intervals[i] > intervals[i - 1])
    }
  })

  it('schedules the next review at least one day ahead', () => {
    const res = calculateSM2('again', { repetitions: 3, easeFactor: 2.5, intervalDays: 20 }, NOW)
    assert.equal(res.nextReviewAt, NOW + MS_PER_DAY)
  })
})

describe('calculateNextReview edge cases', () => {
  it('maps level 1 to 3 days and caps level 5 at 30 days', () => {
    assert.equal(calculateNextReview(true, 1, NOW), NOW + 3 * MS_PER_DAY)
    assert.equal(calculateNextReview(true, 4, NOW), NOW + 30 * MS_PER_DAY)
    assert.equal(calculateNextReview(true, 5, NOW), NOW + 30 * MS_PER_DAY)
    assert.equal(calculateNextReview(true, 99, NOW), NOW + 30 * MS_PER_DAY)
  })

  it('treats negative levels as level 0 and errors as a reset', () => {
    assert.equal(calculateNextReview(true, -3, NOW), NOW + MS_PER_DAY)
    assert.equal(calculateNextReview(false, 5, NOW), NOW + MS_PER_DAY)
    assert.equal(calculateNextReview(false, 0, NOW), NOW + MS_PER_DAY)
  })
})

describe('categorizeScheduleBucket edge cases', () => {
  it('handles the exact now and day boundaries', () => {
    assert.equal(categorizeScheduleBucket(NOW, NOW), 'today')
    assert.equal(categorizeScheduleBucket(NOW + MS_PER_DAY, NOW), 'tomorrow')
    assert.equal(categorizeScheduleBucket(NOW + 2 * MS_PER_DAY, NOW), 'this_week')
    assert.equal(categorizeScheduleBucket(NOW + 7 * MS_PER_DAY, NOW), 'this_week')
    assert.equal(categorizeScheduleBucket(NOW + 8 * MS_PER_DAY, NOW), 'later')
  })

  it('marks any past timestamp as overdue', () => {
    assert.equal(categorizeScheduleBucket(NOW - 1, NOW), 'overdue')
    assert.equal(categorizeScheduleBucket(NOW - 365 * MS_PER_DAY, NOW), 'overdue')
  })

  it('rounds a half day up when bucketing', () => {
    // NOTE: possibly surprising — 7.5 days rounds to 8 and becomes 'later'.
    assert.equal(categorizeScheduleBucket(NOW + 7.5 * MS_PER_DAY, NOW), 'later')
    assert.equal(categorizeScheduleBucket(NOW + 0.5 * MS_PER_DAY, NOW), 'tomorrow')
  })
})

const MATE_A = [
  '[Event "Mate in 1"]',
  '[SetUp "1"]',
  '[FEN "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"]',
  '',
  '1. Ra8#',
].join('\n')

const MATE_B = [
  '[Event "Mate in 1 B"]',
  '[SetUp "1"]',
  '[FEN "7k/6pp/8/8/8/8/6PP/5RK1 w - - 0 1"]',
  '',
  '1. Rf8#',
].join('\n')

describe('parsePuzzleBook edge cases', () => {
  it('returns empty results for empty or whitespace input', () => {
    assert.deepEqual(parsePuzzleBook(''), { puzzles: [], invalid: [] })
    assert.deepEqual(parsePuzzleBook('   \n\t\r\n'), { puzzles: [], invalid: [] })
  })

  it('rejects a game without a FEN header', () => {
    const res = parsePuzzleBook('[Event "No FEN"]\n\n1. e4 e5')
    assert.equal(res.puzzles.length, 0)
    assert.deepEqual(res.invalid, [{ index: 0, reason: 'missing_fen' }])
  })

  it('rejects [SetUp "1"] without [FEN]', () => {
    const res = parsePuzzleBook('[Event "SetUp only"]\n[SetUp "1"]\n\n1. e4 e5')
    assert.equal(res.puzzles.length, 0)
    assert.deepEqual(res.invalid, [{ index: 0, reason: 'missing_fen' }])
  })

  it('rejects a broken FEN', () => {
    const res = parsePuzzleBook(
      '[Event "Broken"]\n[SetUp "1"]\n[FEN "8/8/8/8/8/8/8 w - - 0 1"]\n\n1. e4',
    )
    assert.equal(res.puzzles.length, 0)
    assert.deepEqual(res.invalid, [{ index: 0, reason: 'invalid_fen' }])
  })

  it('parses CRLF input', () => {
    const res = parsePuzzleBook(MATE_A.replace(/\n/g, '\r\n'))
    assert.equal(res.invalid.length, 0)
    assert.equal(res.puzzles.length, 1)
    assert.equal(res.puzzles[0].correct_move, 'a1a8')
    assert.equal(res.puzzles[0].solution_line, 'a1a8')
    assert.equal(res.puzzles[0].title, 'Mate in 1')
    assert.equal(res.puzzles[0].fen_norm, '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - -')
  })

  it('ignores a leading BOM', () => {
    const res = parsePuzzleBook('\uFEFF' + MATE_A)
    assert.equal(res.invalid.length, 0)
    assert.equal(res.puzzles.length, 1)
    assert.equal(res.puzzles[0].title, 'Mate in 1')
  })

  it('splits two games that have no blank line between them', () => {
    const res = parsePuzzleBook(MATE_A + '\n' + MATE_B)
    assert.equal(res.invalid.length, 0)
    assert.deepEqual(res.puzzles.map((p) => p.correct_move), ['a1a8', 'f1f8'])
    assert.deepEqual(res.puzzles.map((p) => p.title), ['Mate in 1', 'Mate in 1 B'])
  })
})

describe('splitMultiPgn / parsePgnHeaders edge cases', () => {
  it('normalizes CRLF and splits two games', () => {
    const pgn =
      '[Event "G1"]\r\n[White "A"]\r\n\r\n1. e4 e5 1-0\r\n\r\n' +
      '[Event "G2"]\r\n[White "B"]\r\n\r\n1. d4 d5 0-1\r\n'
    const games = splitMultiPgn(pgn)
    assert.equal(games.length, 2)
    for (const game of games) assert.ok(!game.includes('\r'))
    assert.equal(parsePgnHeaders(games[0]).event, 'G1')
    assert.equal(parsePgnHeaders(games[1]).event, 'G2')
  })

  it('strips a leading BOM', () => {
    const games = splitMultiPgn('\uFEFF[Event "BOM"]\n[White "W"]\n\n1. e4 e5 *')
    assert.equal(games.length, 1)
    assert.equal(parsePgnHeaders(games[0]).event, 'BOM')
  })

  it('unescapes quotes and backslashes in tag values', () => {
    const headers = parsePgnHeaders('[White "O\\"Brien"]\n[Black "X"]\n\n1. e4 *')
    assert.equal(headers.white, 'O"Brien')
    assert.equal(parsePgnHeaders('[Site "C:\\\\games"]').site, 'C:\\games')
    assert.equal(headers.black, 'X')
  })

  it('keeps Cyrillic names', () => {
    const headers = parsePgnHeaders(
      '[White "Іван Франко"]\n[Black "Михайло Грушевський"]\n\n1. e4 *',
    )
    assert.equal(headers.white, 'Іван Франко')
    assert.equal(headers.black, 'Михайло Грушевський')
  })

  it('falls back to Ukrainian defaults for empty tags', () => {
    const headers = parsePgnHeaders(
      '[Event ""]\n[White ""]\n[Black ""]\n[Round ""]\n[Result ""]\n[WhiteElo ""]\n\n1. e4 *',
    )
    assert.equal(headers.event, 'Казуальна партія')
    assert.equal(headers.white, 'Білі')
    assert.equal(headers.black, 'Чорні')
    assert.equal(headers.round, '?')
    assert.equal(headers.result, '*')
    assert.equal(headers.whiteElo, '')
  })

  it('does not split on a bracket inside a single-line comment', () => {
    const pgn = '[Event "Comment"]\n[White "A"]\n\n1. e4 {[%clk 0:03:00] [FEN] text} e5 *'
    const games = splitMultiPgn(pgn)
    assert.equal(games.length, 1)
    assert.equal(parsePgnHeaders(games[0]).event, 'Comment')
  })

  it('does not split inside a multi-line brace comment', () => {
    const pgn = '[Event "Broken comment"]\n[White "A"]\n\n1. e4 {start\n[FEN "fake"]\nend} e5 *'
    assert.equal(splitMultiPgn(pgn).length, 1)
  })
})

describe('FEN identity across puzzle import and the position cache', () => {
  it('discards counters and preserves castling and en passant in both keys', () => {
    const board = 'r3k2r/8/8/3pP3/8/8/8/R3K2R'
    for (const [rights, ep, counters] of [
      ['KQkq', '-', '0 1'],
      ['KQkq', '-', '7 25'],
      ['-', '-', '7 25'],
      ['KQkq', 'd6', '0 12'],
    ]) {
      const key = [board, 'w', rights, ep].join(' ')
      const fen = key + ' ' + counters
      const pgn = ['[SetUp "1"]', '[FEN "' + fen + '"]', '', '1. Kd2 *'].join('\n')
      const parsed = parsePuzzleBook(pgn)
      assert.deepEqual(parsed.invalid, [])
      assert.equal(parsed.puzzles.length, 1)
      assert.equal(parsed.puzzles[0].fen_norm, key)
      assert.equal(normalizeFen(fen), key)
    }
  })
})
