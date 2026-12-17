import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Square } from 'chess.js'
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Calendar,
  ChevronRight,
} from 'lucide-react'
import { Board } from '../Board'
import type { PuzzleView } from '../../shared/sct-types.ts'
import type { RepetitionAlgorithm, SM2Rating } from '../../shared/repetition.ts'
import { THEME_UA } from '../../shared/tactics'
import { MyAssignments } from './StudentAssignments'
import { MyTrainers } from './MyTrainers'

/** Ukrainian name of a known motif; book puzzles may carry free-form themes. */
const themeLabel = (theme: string) => (THEME_UA as Record<string, string>)[theme] ?? theme

export function PuzzlesPanel({ initialTheme, initialForYou, target, onOpenGame, gameNumber }: {
  onOpenGame: (id: string, halfMove: number) => void
  gameNumber: (id: string) => number | null
  initialTheme?: string
  initialForYou?: boolean
  target?: 'request' | 'assignment' | 'board'
}) {
  const board = useRef<HTMLDivElement>(null)
  const trainers = useRef<HTMLDetailsElement>(null)
  const focusBoard = useRef(target === 'board')
  const puzzleRequest = useRef(0)
  const [puzzles, setPuzzles] = useState<PuzzleView[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [solvedState, setSolvedState] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [algorithm, setAlgorithm] = useState<RepetitionAlgorithm>('sm2')
  const [assignmentsVersion, setAssignmentsVersion] = useState(0)
  const [originFilter, setOriginFilter] = useState<'all' | 'analysis' | 'book' | 'for_you'>(initialForYou ? 'for_you' : 'all')
  const [themeFilter, setThemeFilter] = useState<string | null>(initialTheme ?? null)
  const [nextReviewDate, setNextReviewDate] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [ratingSubmitted, setRatingSubmitted] = useState(false)

  // Schedule view
  const [schedule, setSchedule] = useState<{
    total: number
    buckets: {
      overdue: { id: string; difficulty: number; category: string }[]
      today: { id: string; difficulty: number; category: string }[]
      tomorrow: { id: string; difficulty: number; category: string }[]
      this_week: { id: string; difficulty: number; category: string }[]
      later: { id: string; difficulty: number; category: string }[]
    }
  } | null>(null)

  const loadSchedule = () => {
    fetch('/api/puzzles/schedule')
      .then((res) => res.json() as Promise<NonNullable<typeof schedule>>)
      .then((data) => setSchedule(data))
      .catch((err) => console.error('Failed to load schedule', err))
  }

  const loadPuzzles = (origin = originFilter, theme = themeFilter) => {
    const request = ++puzzleRequest.current
    setLoading(true)
    setLoadError('')
    const params = new URLSearchParams()
    if (origin === 'for_you') params.set('for_you', '1')
    else if (origin !== 'all') params.set('origin', origin)
    if (theme) params.set('theme', theme)
    const query = params.toString()
    const qs = query ? `?${query}` : ''
    fetch(`/api/puzzles/due${qs}`)
      .then((res) => {
        if (!res.ok) throw new Error('Не вдалося завантажити вправи.')
        return res.json() as Promise<{ items: PuzzleView[] }>
      })
      .then(({ items }) => {
        if (request !== puzzleRequest.current) return
        setPuzzles(items || [])
        setCurrentIdx(0)
        setSolvedState('idle')
        setLoading(false)
      })
      .catch((err) => {
        if (request !== puzzleRequest.current) return
        setLoadError((err as Error).message || 'Не вдалося завантажити вправи.')
        setLoading(false)
      })

    loadSchedule()
  }

  useEffect(() => {
    loadPuzzles(originFilter, themeFilter)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originFilter, themeFilter])

  const currentPuzzle = puzzles[currentIdx] || null
  const sourceId = currentPuzzle?.game_id
  const sourcePly = currentPuzzle?.half_move
  const sourceNumber = sourceId ? gameNumber(sourceId) : null

  const showBoard = () => {
    if (!board.current) return
    focusBoard.current = false
    if (trainers.current) trainers.current.open = false
    board.current.focus({ preventScroll: true })
    board.current.scrollIntoView({ block: 'center' })
  }

  useLayoutEffect(() => {
    if (!loading && focusBoard.current) showBoard()
  }, [loading, currentPuzzle])

  // Retain the correct move locally after the first attempt so SM-2 rating can
  // re-submit it without the server leaking correct_move in GET responses (D-01).
  const [solvedMove, setSolvedMove] = useState<string | null>(null)
  const [boardFen, setBoardFen] = useState<string | null>(null)
  const [currentPly, setCurrentPly] = useState(0)
  const [stepNotice, setStepNotice] = useState('')

  useEffect(() => {
    setBoardFen(currentPuzzle?.fen ?? null)
    setCurrentPly(0)
    setStepNotice('')
  }, [currentPuzzle?.id, currentPuzzle?.fen])

  const handleMove = async (from: Square, to: Square, promotion?: string) => {
    if (!currentPuzzle || solvedState === 'correct') return

    const uci = `${from}${to}${promotion || ''}`
    try {
      const res = await fetch(`/api/puzzles/${currentPuzzle.id}/attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answer: uci,
          ply: currentPly,
          algorithm,
        }),
      })
      const data = (await res.json()) as {
        correct: boolean
        completed?: boolean
        correct_move?: string
        next_ply?: number
        next_fen?: string
        next_review_at?: number
        error?: string
      }
      if (!res.ok) {
        setSolvedState('wrong')
        return
      }
      if (data.correct) {
        if (currentPly === 0 && data.correct_move) setSolvedMove(data.correct_move)
        if (data.completed === false && data.next_fen && data.next_ply !== undefined) {
          setBoardFen(data.next_fen)
          setCurrentPly(data.next_ply)
          setSolvedState('idle')
          setStepNotice('Правильно! Хід суперника виконано — знайдіть наступний хід комбінації.')
          return
        }
        setStepNotice('')
        setAssignmentsVersion((v) => v + 1)
        setSolvedState('correct')
        if (data.next_review_at) {
          setNextReviewDate(new Date(data.next_review_at).toLocaleDateString('uk-UA'))
        }
      } else {
        setSolvedState('wrong')
      }
    } catch (err) {
      console.error('Failed to submit puzzle attempt', err)
    }
  }

  const handleSM2Rating = async (rating: SM2Rating) => {
    if (!currentPuzzle || !solvedMove) return
    try {
      const res = await fetch(`/api/puzzles/${currentPuzzle.id}/attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answer: solvedMove,
          algorithm: 'sm2',
          rating,
        }),
      })
      const data = (await res.json()) as { next_review_at?: number }
      setRatingSubmitted(true)
      if (data.next_review_at) {
        setNextReviewDate(new Date(data.next_review_at).toLocaleDateString('uk-UA'))
      }
      setTimeout(() => {
        nextPuzzle()
      }, 900)
    } catch (err) {
      console.error('Rating submission failed', err)
    }
  }

  const nextPuzzle = () => {
    focusBoard.current = true
    setSolvedState('idle')
    setRatingSubmitted(false)
    setNextReviewDate(null)
    setSolvedMove(null)
    if (currentIdx < puzzles.length - 1) {
      setCurrentIdx((prev) => prev + 1)
    } else {
      loadPuzzles()
    }
    loadSchedule()
  }

  const activeFen = boardFen || currentPuzzle?.fen || ''
  const turn = activeFen ? (activeFen.split(' ')[1] === 'w' ? 'w' : 'b') : 'w'

  return (
    <div className="panel puzzles-panel">
      <div className="panel-header">
        <div>
          <h2>Тактичний тренажер (інтервальне повторення)</h2>
          <p className="panel-desc">
            Вправи з ваших зівків і тактичних помилок, а також з імпортованих PGN-книг.
          </p>
        </div>

        {/* Algorithm + origin filter */}
        <div className="algorithm-switcher" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <span className="text-xs text-muted-foreground mr-1">Джерело:</span>
          {(['for_you', 'all', 'analysis', 'book'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              className={`btn-choice btn-sm ${originFilter === opt ? 'active' : ''}`}
              onClick={() => setOriginFilter(opt)}
            >
              {opt === 'for_you' ? 'Для вас' : opt === 'all' ? 'Усі' : opt === 'analysis' ? 'З партій' : 'З книг'}
            </button>
          ))}
          {themeFilter && (
            <button
              type="button"
              className="btn-choice btn-sm active"
              aria-label={`Прибрати фільтр теми ${themeLabel(themeFilter)}`}
              onClick={() => setThemeFilter(null)}
            >
              Тема: {themeLabel(themeFilter)} ✕
            </button>
          )}
          <span className="text-xs text-muted-foreground ml-2 mr-1">Алгоритм:</span>
          <button
            type="button"
            className={`btn-choice btn-sm ${algorithm === 'sm2' ? 'active' : ''}`}
            onClick={() => setAlgorithm('sm2')}
          >
            SM-2
          </button>
          <button
            type="button"
            className={`btn-choice btn-sm ${algorithm === 'leitner' ? 'active' : ''}`}
            onClick={() => setAlgorithm('leitner')}
          >
            Лейтнер (5 рівнів)
          </button>
        </div>
      </div>

      {!loading && !loadError && currentPuzzle && (
        <button className="btn btn-secondary btn-sm" type="button" onClick={showBoard}>До дошки</button>
      )}
      <details ref={trainers} open={target !== 'assignment' && target !== 'board'} className="trainer-details">
        <summary>Зв’язок із тренером</summary>
        <MyTrainers focusRequest={target === 'request'} onChange={() => setAssignmentsVersion((v) => v + 1)} />
      </details>

      <MyAssignments
        focusAssignment={target === 'assignment'}
        version={assignmentsVersion}
        onPick={(theme) => {
          focusBoard.current = true
          if (originFilter === 'all' && themeFilter === theme) loadPuzzles()
          setOriginFilter('all')
          setThemeFilter(theme)
        }}
      />

      {loading ? (
        <div className="p-8 text-center text-muted-foreground">Завантаження вправ…</div>
      ) : loadError ? (
        <div className="alert alert-error" role="alert">
          <XCircle className="w-5 h-5 flex-shrink-0" />
          <div>
            <strong>{loadError}</strong>
            <p className="text-sm mt-1">Перевірте з’єднання та спробуйте ще раз.</p>
            <button type="button" className="btn btn-secondary btn-sm mt-2" onClick={() => loadPuzzles()}>
              Повторити
            </button>
          </div>
        </div>
      ) : puzzles.length === 0 ? (
        <div className="empty-state p-8">
          <Sparkles className="w-12 h-12 empty-icon" />
          <h3>Усі вправи на сьогодні розв’язано!</h3>
          <p>Імпортуйте нові партії або повертайтесь згідно з графіком інтервальних повторень.</p>
        </div>
      ) : (
        <div className="puzzle-solve-layout">
          <div className="puzzle-board-area" ref={board} tabIndex={-1} role="group" aria-labelledby="puzzle-turn">
            <div id="puzzle-turn" className="puzzle-turn-indicator">
              Хід {turn === 'w' ? '⚪ Білих' : '⚫ Чорних'} — знайдіть найкраще рішення
            </div>
            <Board
              fen={activeFen}
              pgn=""
              orientation={turn}
              turn={turn}
              enabled={solvedState !== 'correct'}
              onMove={handleMove}
            />
          </div>

          <div className="puzzle-details-card">
            <div className="puzzle-card-header">
              <span className="puzzle-index">
                Вправа {currentIdx + 1} з {puzzles.length}
              </span>
              <span className="puzzle-difficulty">
                Складність: {'★'.repeat(currentPuzzle.difficulty)}
              </span>
            </div>

            {sourceId && sourcePly != null && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenGame(sourceId, sourcePly)}>
                {sourceNumber == null ? 'Ваша партія' : `Партія №${sourceNumber}`} · до ходу №{Math.ceil(sourcePly / 2)} {sourcePly % 2 ? 'білих' : 'чорних'}
              </button>
            )}

            {(currentPuzzle.title || (currentPuzzle.theme && currentPuzzle.theme !== 'quiet')) && (
              <div className="puzzle-book-meta">
                {currentPuzzle.title && <strong>{currentPuzzle.title}</strong>}
                {currentPuzzle.theme && currentPuzzle.theme !== 'quiet' && <span>Тема: {themeLabel(currentPuzzle.theme)}</span>}
              </div>
            )}

            {solvedState === 'idle' && (
              <div className="puzzle-prompt">
                <p>{stepNotice || "Зробіть хід на дошці для розв’язання вправи."}</p>
              </div>
            )}

            {solvedState === 'wrong' && (
              <div className="puzzle-result wrong">
                <XCircle className="w-6 h-6 mr-2 text-red-400" />
                <div>
                  <strong>Неправильний хід!</strong>
                  <p className="text-sm">Спробуйте ще раз або проаналізуйте позицію.</p>
                </div>
              </div>
            )}

            {solvedState === 'correct' && (
              <div className="puzzle-result correct">
                <CheckCircle2 className="w-6 h-6 mr-2 text-emerald-400" />
                <div>
                  <strong>Блискуче! Хід правильний.</strong>
                  {nextReviewDate && (
                    <p className="text-sm text-emerald-300">
                      Наступне повторення заплановано на: {nextReviewDate}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* SM-2 Anki 4-button grading */}
            {solvedState === 'correct' && algorithm === 'sm2' && !ratingSubmitted && (
              <div className="sm2-grading-box mt-4">
                <span className="sm2-title">Оцініть легкість пригадування:</span>
                <div className="sm2-buttons-grid">
                  <button
                    type="button"
                    className="btn-sm2 again"
                    onClick={() => handleSM2Rating('again')}
                  >
                    <span>Знову</span>
                    <small>1 день</small>
                  </button>
                  <button
                    type="button"
                    className="btn-sm2 hard"
                    onClick={() => handleSM2Rating('hard')}
                  >
                    <span>Важко</span>
                    <small>3 дні</small>
                  </button>
                  <button
                    type="button"
                    className="btn-sm2 good"
                    onClick={() => handleSM2Rating('good')}
                  >
                    <span>Добре</span>
                    <small>6 днів</small>
                  </button>
                  <button
                    type="button"
                    className="btn-sm2 easy"
                    onClick={() => handleSM2Rating('easy')}
                  >
                    <span>Легко</span>
                    <small>15+ днів</small>
                  </button>
                </div>
              </div>
            )}

            {solvedState === 'correct' && (
              <button
                type="button"
                className="btn btn-primary mt-6 w-full"
                onClick={nextPuzzle}
              >
                Наступна вправа <ChevronRight className="w-4 h-4 ml-1" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Spaced Repetition Calendar Buckets */}
      {schedule && (
        <div className="schedule-buckets-section mt-8">
          <h3>
            <Calendar className="w-5 h-5 inline-block mr-2" />
            Календар повторень (Всього на обліку: {schedule.total})
          </h3>
          <div className="buckets-grid">
            <div className="bucket-card">
              <span className="bucket-name">Прострочено</span>
              <span className="bucket-count text-red-400">{schedule.buckets.overdue.length}</span>
            </div>
            <div className="bucket-card">
              <span className="bucket-name">Сьогодні</span>
              <span className="bucket-count text-orange-400">{schedule.buckets.today.length}</span>
            </div>
            <div className="bucket-card">
              <span className="bucket-name">Завтра</span>
              <span className="bucket-count text-yellow-400">{schedule.buckets.tomorrow.length}</span>
            </div>
            <div className="bucket-card">
              <span className="bucket-name">Цього тижня</span>
              <span className="bucket-count text-blue-400">{schedule.buckets.this_week.length}</span>
            </div>
            <div className="bucket-card">
              <span className="bucket-name">Пізніше</span>
              <span className="bucket-count text-emerald-400">{schedule.buckets.later.length}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
