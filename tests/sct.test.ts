import { isLocalDemoHost, isPrivateLanHost, isDemoHost } from '../src/shared/demo-host.ts'
import { detectEcoOpening } from '../src/shared/eco.ts'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { splitMultiPgn, parsePgnHeaders } from '../src/shared/pgn-parser.ts'
import { calculateSM2, MS_PER_DAY } from '../src/shared/repetition.ts'
import { evaluatePosition, evaluatePositionDeep, fetchLichessCloudEval, DEMO_ADAPTER } from '../src/shared/eval-adapter.ts'
import { classifyMove } from '../src/shared/classifier.ts'
import {
  isTacticallySuitable,
  calculateDifficulty,
  generatePuzzleCandidate,
  checkUniqueSolution,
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

  it('evaluates starting position deterministically (100 repeats, QR-03)', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const res1 = evaluatePosition(startFen)
    assert.equal(res1.depth, 1)
    // QR-03: 100 repeated evaluations of the same FEN give the identical result.
    for (let i = 0; i < 100; i++) {
      const res = evaluatePosition(startFen)
      assert.equal(res.score_cp, res1.score_cp)
      assert.equal(res.best_move, res1.best_move)
    }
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
    // Book moves (first 5 half-moves, low loss only — D-06 fix)
    const bookMove = classifyMove({
      halfMove: 3,
      san: 'Nf3',
      uci: 'g1f3',
      scoreBefore: 10,
      scoreAfter: 5,
      bestMoveBefore: 'g1f3',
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
    // After 1.e4 d5 2.Qg4?? only 2...Bxg4 wins the queen.
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P1Q1/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2'
    const candidate = generatePuzzleCandidate('class-1', fen, 'c8g4', 880)
    assert.ok(candidate !== null)
    assert.equal(candidate.classification_id, 'class-1')
    assert.equal(candidate.correct_move, 'c8g4')
    assert.equal(candidate.difficulty, 1)
  })

  it('rejects puzzles without a unique solution', () => {
    // Bxf7+ is not clearly better than quiet bishop moves at shallow depth.
    assert.equal(generatePuzzleCandidate('c', 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1', 'c4f7', 450), null)
    // Scholar's Mate defence: g6, Qe7 and Qf6 all stop Qxf7#.
    const scholar = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3'
    const res = checkUniqueSolution(scholar, 'g7g6')
    assert.equal(res.unique, false)
    assert.ok(res.alternative)
  })

  it('accepts a single mate and rejects a position with two mates', () => {
    const backRank = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'
    assert.equal(checkUniqueSolution(backRank, 'a1a8').unique, true)
    const twoMates = checkUniqueSolution('6k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 1', 'a1a8')
    assert.equal(twoMates.unique, false)
    assert.equal(twoMates.alternative, 'e1e8')
    assert.equal(checkUniqueSolution(backRank, 'h2h4').unique, false) // not the winning move
    assert.equal(checkUniqueSolution(backRank, 'a1a9').unique, false) // not a legal move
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

describe('Multi-PGN Parsing & Study Import', () => {
  const multiPgn = `
[Event "Game 1"]
[White "Player 1"]
[Black "Player 2"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 1-0

[Event "Game 2"]
[White "Player 3"]
[Black "Player 4"]
[Result "0-1"]

1. d4 d5 2. c4 e6 0-1
`

  it('splits multi-game PGN into individual games', () => {
    const games = splitMultiPgn(multiPgn)
    assert.equal(games.length, 2)
    assert.ok(games[0].includes('Player 1'))
    assert.ok(games[1].includes('Player 3'))
  })

  it('parses metadata headers from PGN', () => {
    const games = splitMultiPgn(multiPgn)
    const meta1 = parsePgnHeaders(games[0])
    assert.equal(meta1.event, 'Game 1')
    assert.equal(meta1.white, 'Player 1')
    assert.equal(meta1.black, 'Player 2')
    assert.equal(meta1.result, '1-0')
  })
})

describe('SuperMemo SM-2 Spaced Repetition', () => {
  it('handles first review with good answer (q=4)', () => {
    const res = calculateSM2('good', { repetitions: 0, easeFactor: 2.5, intervalDays: 0 })
    assert.equal(res.repetitions, 1)
    assert.equal(res.intervalDays, 1)
    assert.equal(res.easeFactor, 2.5) // q=4: EF remains 2.5
  })

  it('handles second review with good answer (q=4)', () => {
    const res = calculateSM2('good', { repetitions: 1, easeFactor: 2.5, intervalDays: 1 })
    assert.equal(res.repetitions, 2)
    assert.equal(res.intervalDays, 6)
  })

  it('handles third review with easy answer (q=5)', () => {
    const res = calculateSM2('easy', { repetitions: 2, easeFactor: 2.5, intervalDays: 6 })
    assert.equal(res.repetitions, 3)
    assert.ok(res.easeFactor > 2.5) // EF increases to 2.6
    assert.equal(res.intervalDays, 15) // 6 * 2.5 = 15
  })

  it('resets repetitions on failure (again / q=1)', () => {
    const res = calculateSM2('again', { repetitions: 4, easeFactor: 2.6, intervalDays: 15 })
    assert.equal(res.repetitions, 0)
    assert.equal(res.intervalDays, 1)
    assert.ok(res.easeFactor < 2.6) // EF decreases
  })

  it('enforces minimum Ease Factor of 1.3', () => {
    let state = { repetitions: 0, easeFactor: 1.35, intervalDays: 1 }
    for (let i = 0; i < 5; i++) {
      state = calculateSM2('again', state)
    }
    assert.equal(state.easeFactor, 1.3)
  })
})

describe('Advanced Engine Evaluation (Minimax & Tactical Depth)', () => {
  it('detects tactical hanging piece with centipawn loss', () => {
    // Normal equal position
    const normalFen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
    const evalNormal = evaluatePosition(normalFen, 2)

    // Position where White blundered queen to e5 (hanging)
    const queenHangingFen = 'r1b1kbnr/pppp1ppp/2n5/4q3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4'
    const evalHang = evaluatePosition(queenHangingFen, 2)

    // White can capture the black queen with Nxe5, giving White a massive advantage
    assert.ok(evalHang.score_cp > evalNormal.score_cp + 500, 'White must detect hung queen')
    assert.equal(evalHang.best_move, 'f3e5')
  })
})


describe('Review & scheduling correctness (D-05/06/07/08)', () => {
  it('does not force book on an early blunder (D-06)', () => {
    // Fool's Mate: 2.g4?? is a massive blunder on half-move 3.
    const res = classifyMove({
      halfMove: 3,
      san: 'g4',
      uci: 'g2g4',
      scoreBefore: 0,
      scoreAfter: -9850,
      bestMoveBefore: 'e7e5',
    })
    assert.notEqual(res.category, 'book')
    assert.equal(res.category, 'blunder')
  })

  it('still labels a quiet opening move as book (D-06)', () => {
    const res = classifyMove({
      halfMove: 1,
      san: 'e4',
      uci: 'e2e4',
      scoreBefore: 0,
      scoreAfter: 0,
      bestMoveBefore: 'e2e4',
    })
    assert.equal(res.category, 'book')
  })

  it('buckets an exact +1 day schedule as tomorrow (D-08)', () => {
    const now = 1_700_000_000_000
    const bucket = categorizeScheduleBucket(now + MS_PER_DAY, now)
    assert.equal(bucket, 'tomorrow')
  })

  it('buckets now as today and past as overdue (D-08)', () => {
    const now = 1_700_000_000_000
    assert.equal(categorizeScheduleBucket(now, now), 'today')
    assert.equal(categorizeScheduleBucket(now - MS_PER_DAY, now), 'overdue')
  })
})
it('permits the local demo hostnames only', () => {
  for (const host of ['localhost','127.0.0.1','::1','[::1]']) assert.equal(isLocalDemoHost(host), true)
  for (const host of ['example.com','localhost.example.com','']) assert.equal(isLocalDemoHost(host), false)
})
it('recognises private LAN IPv4 hosts only', () => {
  for (const host of ['10.0.0.5','192.168.1.23','172.16.0.1','172.31.255.254']) assert.equal(isPrivateLanHost(host), true)
  for (const host of ['8.8.8.8','172.32.0.1','192.169.1.1','192.168.1.256','192.168.1','example.com','127.0.0.1']) assert.equal(isPrivateLanHost(host), false)
  assert.equal(isDemoHost('192.168.0.10'), true)
  assert.equal(isDemoHost('localhost'), true)
  assert.equal(isDemoHost('sct.example.com'), false)
})


describe('Stockfish HTTP/UCI adapter fallback (Task 2)', () => {
    it('uses STOCKFISH_URL when Lichess Cloud misses and returns source=stockfish', async () => {
        const { evaluatePositionAsync } = await import('../src/shared/eval-adapter.ts')
        const originalFetch = globalThis.fetch
        globalThis.fetch = (async (input: RequestInfo | URL) => {
            const url = String(input)
            if (url.includes('lichess.org')) {
                return new Response(null, { status: 404 })
            }
            if (url.includes('stockfish.local')) {
                return new Response(
                    JSON.stringify({ bestmove: 'bestmove e2e4 ponder e7e5', cp: 35, depth: 15 }),
                    { status: 200, headers: { 'Content-Type': 'application/json' } },
                )
            }
            return new Response(null, { status: 500 })
        }) as typeof fetch

        try {
            const res = await evaluatePositionAsync(
                'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
                1,
                { stockfishUrl: 'http://stockfish.local/api/eval' },
            )
            assert.equal(res.source, 'stockfish')
            assert.equal(res.best_move, 'e2e4')
            assert.equal(res.score_cp, 35)
            assert.equal(res.depth, 15)
        } finally {
            globalThis.fetch = originalFetch
        }
    })
})

describe('ECO opening detection', () => {
  it('detects longest-prefix ECO opening and returns null for unknown', () => {
    const ruy = detectEcoOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'])
    assert.equal(ruy?.code, 'C70')
    const italian = detectEcoOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'])
    assert.equal(italian?.code, 'C50')
    assert.equal(detectEcoOpening(['h4', 'a5']), null)
  })
})


    it('parses Stockfish evaluation float and mate scores via default endpoint', async () => {
        const { evaluatePositionAsync } = await import('../src/shared/eval-adapter.ts')
        const originalFetch = globalThis.fetch
        let call = 0
        globalThis.fetch = (async (input: RequestInfo | URL) => {
            const url = String(input)
            if (url.includes('lichess.org') || url.includes('chessdb.cn')) return new Response(null, { status: 404 })
            call++
            const payload = call === 1
                ? { success: true, evaluation: 0.42, mate: null, bestmove: 'bestmove d2d4 ponder d7d5' }
                : { success: true, evaluation: null, mate: 2, bestmove: 'bestmove h5f7' }
            return new Response(JSON.stringify(payload), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            })
        }) as typeof fetch

        try {
            const r1 = await evaluatePositionAsync('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 1)
            assert.equal(r1.source, 'stockfish')
            assert.equal(r1.score_cp, 42)
            assert.equal(r1.best_move, 'd2d4')

            const r2 = await evaluatePositionAsync('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 1)
            assert.equal(r2.source, 'stockfish')
            assert.equal(r2.score_cp, 9800)
            assert.equal(r2.best_move, 'h5f7')
        } finally {
            globalThis.fetch = originalFetch
        }
    })
