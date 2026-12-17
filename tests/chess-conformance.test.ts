import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Chess } from 'chess.js'
import { classifyMove } from '../src/shared/classifier.ts'
import { evaluatePosition } from '../src/shared/eval-adapter.ts'
import { parsePgnHeaders, splitMultiPgn } from '../src/shared/pgn-parser.ts'
import { parsePuzzleBook } from '../src/shared/puzzle-book.ts'
import { normalizeFen } from '../src/worker/types.ts'
import { initialize } from '../src/worker/db/schema.ts'
import { positionsRouter } from '../src/worker/routes/positions.ts'
import { SqliteD1 } from './helpers/d1-sqlite.ts'

const afterWhiteE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const mateInOne = '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1'
const promotion = '7k/P7/8/8/8/8/8/7K w - - 0 1'

function book(fen: string, moves: string): string {
  return ['[Event "Тактика"]', '[SetUp "1"]', '[FEN "' + fen + '"]', '', moves].join('\n')
}

describe('PGN, основний варіант і складені позиції', () => {
  it('зберігає українські імена, розділяє дві партії та ігнорує коментарі, NAG і побічний варіант', () => {
    const annotated = '[Event "Турнір"]\n[White "Євген"]\n[Black "Софія"]\n\n1. e4 {центр} e5 $1 (1... c5) 2. Nf3 *'
    const second = book(afterWhiteE4, '1... e5 *')
    const games = splitMultiPgn((annotated + '\n\n' + second).replaceAll('\n', '\r\n'))
    assert.equal(games.length, 2)
    assert.equal(parsePgnHeaders(games[0]).white, 'Євген')
    assert.equal(parsePgnHeaders(games[0]).black, 'Софія')
    assert.equal(parsePgnHeaders(games[1]).event, 'Тактика')
    const replay = new Chess()
    replay.loadPgn(games[0])
    assert.deepEqual(replay.history(), ['e4', 'e5', 'Nf3'])
    assert.equal(replay.get('c7')?.type, 'p')
    assert.equal(replay.get('f3')?.type, 'n')
  })

  it('читає PGN із початковим ходом чорних та перетворенням пішака', () => {
    const result = parsePuzzleBook(book(afterWhiteE4, '1... e5 2. Nf3 *') + '\n\n' + book(promotion, '1. a8=N *'))
    assert.deepEqual(result.invalid, [])
    assert.equal(result.puzzles.length, 2)
    const [black, promoted] = result.puzzles
    assert.equal(black.fen, afterWhiteE4)
    assert.equal(black.fen_norm, normalizeFen(afterWhiteE4))
    assert.equal(black.correct_move, 'e7e5')
    assert.equal(black.solution_line, 'e7e5 g1f3')
    assert.equal(promoted.correct_move, 'a7a8n')
  })

  it('інтерпретує коротку рокіровку та взяття на проході', () => {
    const castlingFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    const epFen = '7k/8/8/3pP3/8/8/8/7K w - d6 0 2'
    const result = parsePuzzleBook(book(castlingFen, '1. O-O O-O-O *') + '\n\n' + book(epFen, '2. exd6 *'))
    assert.deepEqual(result.invalid, [])
    assert.equal(result.puzzles[0].solution_line, 'e1g1 e8c8')
    assert.equal(result.puzzles[1].correct_move, 'e5d6')
    const board = new Chess(epFen)
    assert.ok(board.move('exd6').isEnPassant())
    assert.equal(board.get('d5'), undefined)
    assert.equal(board.get('d6')?.color, 'w')
    assert.notEqual(normalizeFen(epFen), normalizeFen(epFen.replace(' d6 ', ' - ')))
  })
})

describe('FEN та легальність', () => {
  it('ключ кешу включає сторону ходу, рокіровку, поле взяття на проході та ігнорує два лічильники', () => {
    const withCounters = afterWhiteE4.replace('0 1', '14 27')
    assert.equal(new Chess(withCounters).fen(), withCounters)
    assert.equal(new Chess(afterWhiteE4).turn(), 'b')
    assert.equal(normalizeFen(withCounters), normalizeFen(afterWhiteE4))
    assert.equal(normalizeFen(afterWhiteE4), afterWhiteE4.split(' ').slice(0, 4).join(' '))
    assert.notEqual(normalizeFen(afterWhiteE4.replace(' b ', ' w ')), normalizeFen(afterWhiteE4))
    assert.notEqual(normalizeFen(afterWhiteE4.replace('KQkq', 'Kq')), normalizeFen(afterWhiteE4))
    assert.throws(() => new Chess(afterWhiteE4.replace(' b ', ' x ')))
    assert.throws(() => new Chess(afterWhiteE4.replace('0 1', '-1 0')))
    assert.throws(() => new Chess('8/8/8/8/8/8/8/8 w - - 0 1'))
  })

  it('обмежує зв’язану туру і вимагає відповіді на шах', () => {
    const pinned = new Chess('4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1')
    assert.equal(pinned.isCheck(), false)
    assert.throws(() => pinned.move('Rd2'))
    assert.equal(pinned.move('Rxe8+').lan, 'e2e8')
    assert.equal(pinned.isCheck(), true)
    const inCheck = new Chess('4r1k1/8/8/8/8/8/P7/4K3 w - - 0 1')
    assert.ok(inCheck.isCheck())
    assert.throws(() => inCheck.move('a4'))
    assert.equal(inCheck.move('Kd1').lan, 'e1d1')
  })

  it('розрізняє чотири перетворення, пат та мат', () => {
    const board = new Chess(promotion)
    assert.deepEqual(board.moves({ square: 'a7', verbose: true }).map(m => m.promotion).sort(), ['b', 'n', 'q', 'r'])
    assert.equal(board.move('a8=N').promotion, 'n')
    assert.equal(board.get('a8')?.type, 'n')
    const draw = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    assert.ok(draw.isStalemate())
    assert.equal(draw.isCheckmate(), false)
    assert.equal(evaluatePosition(draw.fen()).score_cp, 0)
    const mate = new Chess('7k/6Q1/6K1/8/8/8/8/8 b - - 1 1')
    assert.ok(mate.isCheckmate())
    assert.equal(mate.isStalemate(), false)
    assert.equal(evaluatePosition(mate.fen()).best_move, null)
  })
})

function classifyLoss(loss: number, halfMove: number) {
  return classifyMove({
    halfMove, san: 'Nf3', uci: 'g1f3',
    scoreBefore: halfMove % 2 === 1 ? loss : 0,
    scoreAfter: halfMove % 2 === 1 ? 0 : loss,
    bestMoveBefore: null,
  })
}

describe('Класифікація у сантипішаках', () => {
  for (const [loss, category] of [
    [50, 'good'], [51, 'inaccuracy'], [100, 'inaccuracy'],
    [101, 'mistake'], [200, 'mistake'], [201, 'blunder'],
  ] as const) {
    it(String(loss) + ' → ' + category + ' для обох кольорів', () => {
      assert.deepEqual(classifyLoss(loss, 7), { category, evalLoss: loss })
      assert.deepEqual(classifyLoss(loss, 8), { category, evalLoss: loss })
    })
  }
  it('присвоює book лише без значної втрати у перших п’яти півходах', () => {
    assert.equal(classifyLoss(50, 5).category, 'book')
    assert.equal(classifyLoss(51, 5).category, 'inaccuracy')
    assert.equal(classifyLoss(201, 1).category, 'blunder')
    assert.equal(classifyLoss(0, 6).category, 'good')
  })
})

describe('Оцінювання без мережі', () => {
  it('завершує гру матом в один і рятує ферзя з-під удару пішака', () => {
    const board = new Chess(mateInOne)
    const result = evaluatePosition(mateInOne, 1)
    assert.equal(result.source, 'minimax')
    assert.equal(result.depth, 1)
    assert.ok(result.best_move)
    board.move(result.best_move)
    assert.ok(board.isCheckmate())
    assert.equal(result.score_cp, 9900)
    assert.equal(evaluatePosition(board.fen(), 2).score_cp, 10000)

    const threatened = new Chess('k7/8/8/8/8/3p4/4Q3/7K w - - 0 1')
    assert.ok(threatened.isAttacked('e2', 'b'))
    const escape = evaluatePosition(threatened.fen(), 2)
    assert.ok(escape.best_move)
    assert.equal(escape.best_move, 'e2d3')
    threatened.move(escape.best_move)
    assert.equal(threatened.moves({ verbose: true }).some(m => m.captured === 'q'), false)
  })

  it('відрізняє мат за один хід від завершеної партії для обох кольорів', () => {
    const demo = new Chess()
    demo.loadPgn('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 *')
    const white = evaluatePosition(demo.fen(), 2)
    assert.equal(white.best_move, 'h5f7')
    assert.equal(white.score_cp, 9900)
    const black = new Chess('8/8/8/8/8/6k1/5q2/7K b - - 0 1')
    const reply = evaluatePosition(black.fen(), 2)
    assert.equal(reply.score_cp, -9900)
    assert.ok(reply.best_move)
    black.move(reply.best_move)
    assert.ok(black.isCheckmate())
    assert.equal(evaluatePosition(black.fen(), 2).score_cp, -10000)
  })

  it('повторює свіжу оцінку EVAL_MODE=static у двох окремих БД', async () => {
    async function freshEvaluation() {
      const db = new SqliteD1()
      try {
        await initialize(db as unknown as D1Database)
        const response = await positionsRouter.request('/api/positions/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fen: mateInOne }),
        }, { DB: db, EVAL_MODE: 'static' })
        assert.equal(response.status, 200)
        return await response.json()
      } finally {
        db.close()
      }
    }
    const first = await freshEvaluation()
    const second = await freshEvaluation()
    assert.deepEqual(first, second)
    assert.equal(first.cached, false)
    assert.equal(first.source, 'minimax')
    assert.equal(first.best_move, evaluatePosition(mateInOne, 1).best_move)
  })
})


it('falls back to minimax on timeout, 429 and 503', async () => {
  const {evaluatePositionAsync} = await import('../src/shared/eval-adapter.ts')
  const original = globalThis.fetch
  try {
    for (const status of [0,429,503]) {
      globalThis.fetch = async () => {
        if (!status) throw new DOMException('Timeout', 'AbortError')
        return new Response(null, {status})
      }
      const result = await evaluatePositionAsync('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',1,{timeoutMs:10,retries:0})
      assert.equal(result.source,'minimax')
      assert.equal(result.best_move,'a1a8')
    }
  } finally { globalThis.fetch = original }
})
