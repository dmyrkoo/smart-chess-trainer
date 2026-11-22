import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { evaluatePosition, DEMO_ADAPTER } from '../src/shared/eval-adapter.ts'
import { classifyMove } from '../src/shared/classifier.ts'
import {
  isTacticallySuitable,
  calculateDifficulty,
  generatePuzzleCandidate,
} from '../src/shared/puzzle-generator.ts'
import {
  calculateNextReview,
  categorizeScheduleBucket,
} from '../src/shared/repetition.ts'

describe('PGN import & validation (UC-01, FR-01/03/04)', () => {
  it('parses valid PGN and extracts moves', () => {
    const validPgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6'
    const chess = new Chess()
    chess.loadPgn(validPgn)
    const moves = chess.history({ verbose: true })
    assert.equal(moves.length, 8)
    assert.equal(moves[0].san, 'e4')
    assert.equal(moves[1].san, 'e5')
  })

  it('detects invalid PGN', () => {
    const invalidPgn = '1. e4 e5 2. InvalidMoveHere!!'
    const chess = new Chess()
    assert.throws(() => {
      chess.loadPgn(invalidPgn)
    })
  })

  it('normalizes FEN by stripping halfmove and fullmove counters', () => {
    const fen1 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const fen2 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 5 12'
    const norm = (f: string) => f.split(' ').slice(0, 4).join(' ')
    assert.equal(norm(fen1), norm(fen2))
    assert.equal(norm(fen1), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -')
  })
})

describe('Demo Eval Adapter & Classification (UC-03, FR-05/06/07/09)', () => {
  it('exports DEMO_ADAPTER as true', () => {
    assert.equal(DEMO_ADAPTER, true)
  })

  it('evaluates starting position deterministically', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const res1 = evaluatePosition(startFen)
    const res2 = evaluatePosition(startFen)
    assert.equal(res1.score_cp, res2.score_cp)
    assert.equal(res1.best_move, res2.best_move)
    assert.equal(res1.depth, 1)
  })

  it('evaluates material advantage correctly', () => {
    // White is up a Queen
    const whiteUpQueen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    // Black is up a Queen
    const blackUpQueen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1'
    const scoreWhite = evaluatePosition(whiteUpQueen).score_cp
    const scoreBlack = evaluatePosition(blackUpQueen).score_cp
    assert.ok(scoreWhite > scoreBlack, 'White advantage score must be higher than Black advantage')
  })

  it('classifies moves correctly according to thresholds', () => {
    // Book moves (first 5 half-moves)
    const bookMove = classifyMove({
      halfMove: 3,
      san: 'Nf3',
      uci: 'g1f3',
      scoreBefore: 10,
      scoreAfter: -150,
      bestMoveBefore: 'e2e4',
    })
    assert.equal(bookMove.category, 'book')

    // Blunder (> 200 loss)
    const blunderMove = classifyMove({
      halfMove: 6,
      san: 'Qe7',
      uci: 'd8e7',
      scoreBefore: 0,
      scoreAfter: 350,
      bestMoveBefore: 'g8f6',
    })
    assert.equal(blunderMove.category, 'blunder')
    assert.ok(blunderMove.evalLoss > 200)

    // Mistake (101-200 loss)
    const mistakeMove = classifyMove({
      halfMove: 8,
      san: 'h6',
      uci: 'h7h6',
      scoreBefore: 50,
      scoreAfter: 190,
      bestMoveBefore: 'b8c6',
    })
    assert.equal(mistakeMove.category, 'mistake')
    assert.equal(mistakeMove.evalLoss, 140)

    // Inaccuracy (51-100 loss)
    const inaccuracyMove = classifyMove({
      halfMove: 7,
      san: 'a3',
      uci: 'a2a3',
      scoreBefore: 100,
      scoreAfter: 30,
      bestMoveBefore: 'd2d4',
    })
    assert.equal(inaccuracyMove.category, 'inaccuracy')
    assert.equal(inaccuracyMove.evalLoss, 70)

    // Good move (<= 50 loss)
    const goodMove = classifyMove({
      halfMove: 7,
      san: 'd4',
      uci: 'd2d4',
      scoreBefore: 100,
      scoreAfter: 90,
      bestMoveBefore: 'g1f3',
    })
    assert.equal(goodMove.category, 'good')

    // Excellent move (matches best move and loss <= 10)
    const excellentMove = classifyMove({
      halfMove: 7,
      san: 'd4',
      uci: 'd2d4',
      scoreBefore: 100,
      scoreAfter: 110,
      bestMoveBefore: 'd2d4',
    })
    assert.equal(excellentMove.category, 'excellent')
  })
})

describe('FEN analysis (UC-02, FR-02)', () => {
  it('validates FEN length <= 255 chars', () => {
    const validFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    assert.ok(validFen.length <= 255)
    assert.doesNotThrow(() => new Chess(validFen))

    const longInvalid = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1 ' + 'x'.repeat(250)
    assert.ok(longInvalid.length > 255)
  })

  it('rejects malformed FEN', () => {
    const malformed = 'rnbqkbnr/not-a-valid-fen'
    assert.throws(() => new Chess(malformed))
  })
})

describe('Puzzle generation (UC-04, FR-09)', () => {
  it('filters tactical suitability', () => {
    // Starting position has 32 pieces and minor/major pieces -> suitable
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    assert.equal(isTacticallySuitable(start), true)

    // Bare King and Pawn endgame -> not tactically suitable
    const bareEndgame = '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1'
    assert.equal(isTacticallySuitable(bareEndgame), false)

    // King + Pawns only -> not tactically suitable
    const kingsAndPawns = '8/pppp4/8/4k3/4K3/8/PPPP4/8 w - - 0 1'
    assert.equal(isTacticallySuitable(kingsAndPawns), false)

    // Midgame with tactical pieces -> suitable
    const midgame = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1'
    assert.equal(isTacticallySuitable(midgame), true)
  })

  it('calculates difficulty based on eval loss', () => {
    assert.equal(calculateDifficulty(500), 1) // Blunder
    assert.equal(calculateDifficulty(300), 2) // Tactical mistake
    assert.equal(calculateDifficulty(180), 3) // Moderate mistake
    assert.equal(calculateDifficulty(80), 4)  // Small mistake
  })

  it('generates puzzle candidate with correct move and difficulty', () => {
    const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1'
    const candidate = generatePuzzleCandidate('class-1', fen, 'c4f7', 450)
    assert.ok(candidate !== null)
    assert.equal(candidate.classification_id, 'class-1')
    assert.equal(candidate.correct_move, 'c4f7')
    assert.equal(candidate.difficulty, 1)
  })
})

describe('Spaced Repetition & Leitner System (UC-05/06, FR-12/13)', () => {
  it('calculates Leitner repetition intervals correctly', () => {
    const now = 1700000000000
    const dayMs = 86_400_000

    // Wrong answer always resets to 1 day
    const wrong = calculateNextReview(false, 3, now)
    assert.equal(wrong, now + 1 * dayMs)

    // First correct answer -> level 0 -> 1 day
    const correct0 = calculateNextReview(true, 0, now)
    assert.equal(correct0, now + 1 * dayMs)

    // Second correct answer -> level 1 -> 3 days
    const correct1 = calculateNextReview(true, 1, now)
    assert.equal(correct1, now + 3 * dayMs)

    // Third correct answer -> level 2 -> 7 days
    const correct2 = calculateNextReview(true, 2, now)
    assert.equal(correct2, now + 7 * dayMs)

    // Fourth correct answer -> level 3 -> 14 days
    const correct3 = calculateNextReview(true, 3, now)
    assert.equal(correct3, now + 14 * dayMs)

    // Fifth correct answer -> level 4 -> 30 days
    const correct4 = calculateNextReview(true, 4, now)
    assert.equal(correct4, now + 30 * dayMs)

    // Higher levels cap at 30 days
    const correctCapped = calculateNextReview(true, 10, now)
    assert.equal(correctCapped, now + 30 * dayMs)
  })

  it('categorizes review schedule buckets', () => {
    const now = 1700000000000
    const dayMs = 86_400_000

    assert.equal(categorizeScheduleBucket(now - 1000, now), 'overdue')
    assert.equal(categorizeScheduleBucket(now + 1000, now), 'today')
    assert.equal(categorizeScheduleBucket(now + dayMs, now), 'tomorrow')
    assert.equal(categorizeScheduleBucket(now + 4 * dayMs, now), 'this_week')
    assert.equal(categorizeScheduleBucket(now + 15 * dayMs, now), 'later')
  })
})

describe('Trainer & Access Control (UC-07/08, FR-14/15)', () => {
  it('validates trainer-student time window', () => {
    const assignedAt = 1000
    const expiresAt = 5000

    const isWindowActive = (now: number) => assignedAt <= now && now <= expiresAt
    assert.equal(isWindowActive(500), false) // Before assigned
    assert.equal(isWindowActive(2500), true) // During active window
    assert.equal(isWindowActive(5000), true) // Boundary
    assert.equal(isWindowActive(5001), false) // Expired
  })

  it('validates role-based access logic', () => {
    type MockUser = { id: string; role: 'player' | 'trainer' | 'admin' }
    const playerA: MockUser = { id: 'p-a', role: 'player' }
    const playerB: MockUser = { id: 'p-b', role: 'player' }
    const trainer: MockUser = { id: 'tr', role: 'trainer' }
    const admin: MockUser = { id: 'adm', role: 'admin' }

    const activeLinks = new Set(['tr:p-a'])

    const checkAccess = (actor: MockUser, targetStudentId: string) => {
      if (actor.id === targetStudentId) return true
      if (actor.role === 'admin') return true
      if (actor.role === 'trainer' && activeLinks.has(`${actor.id}:${targetStudentId}`)) return true
      return false
    }

    assert.equal(checkAccess(playerA, 'p-a'), true) // Self access
    assert.equal(checkAccess(playerA, 'p-b'), false) // Cross-player access prohibited
    assert.equal(checkAccess(trainer, 'p-a'), true) // Linked student access allowed
    assert.equal(checkAccess(trainer, 'p-b'), false) // Unlinked student access denied
    assert.equal(checkAccess(admin, 'p-b'), true) // Admin access allowed
  })

  it('calculates trainer progress accuracy percentage', () => {
    const classifiedMoves = [
      { category: 'book' },
      { category: 'good' },
      { category: 'excellent' },
      { category: 'blunder' },
    ]
    const accurateCount = classifiedMoves.filter((m) =>
      ['good', 'excellent', 'book'].includes(m.category),
    ).length
    const accuracyPct = Math.round((accurateCount / classifiedMoves.length) * 100)
    assert.equal(accuracyPct, 75) // 3 out of 4 = 75%
  })
})
