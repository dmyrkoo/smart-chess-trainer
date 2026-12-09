import { useLanguage } from '../language'
import { useEffect, useState } from 'react'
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

export function PuzzlesPanel({ initialTheme, initialForYou }: { initialTheme?: string; initialForYou?: boolean } = {}) {
  const { t, language } = useLanguage()
  const [puzzles, setPuzzles] = useState<PuzzleView[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [solvedState, setSolvedState] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [algorithm, setAlgorithm] = useState<RepetitionAlgorithm>('sm2')
  const [trainerLinksVersion, setTrainerLinksVersion] = useState(0)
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
        if (!res.ok) throw new Error(t("Не вдалося завантажити вправи."))
        return res.json() as Promise<{ items: PuzzleView[] }>
      })
      .then(({ items }) => {
        setPuzzles(items || [])
        setCurrentIdx(0)
        setSolvedState('idle')
        setLoading(false)
      })
      .catch((err) => {
        setLoadError((err as Error).message || t("Не вдалося завантажити вправи."))
        setLoading(false)
      })

    loadSchedule()
  }

  useEffect(() => {
    loadPuzzles(originFilter, themeFilter)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originFilter, themeFilter])

  const currentPuzzle = puzzles[currentIdx] || null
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
          setStepNotice(t("Правильно! Хід суперника виконано — знайдіть наступний хід комбінації."))
          return
        }
        setStepNotice('')
        setSolvedState('correct')
        if (data.next_review_at) {
          setNextReviewDate(new Date(data.next_review_at).toLocaleDateString(language === 'en' ? 'en-GB' : 'uk-UA'))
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
        setNextReviewDate(new Date(data.next_review_at).toLocaleDateString(language === 'en' ? 'en-GB' : 'uk-UA'))
      }
      setTimeout(() => {
        nextPuzzle()
      }, 900)
    } catch (err) {
      console.error('Rating submission failed', err)
    }
  }

  const nextPuzzle = () => {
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
          <h2>{t("Тактичний тренажер (інтервальне повторення)")}</h2>
          <p className="panel-desc">
            {t("Вправи з ваших зівків і тактичних помилок, а також з імпортованих PGN-книг.")}
          </p>
        </div>

        {/* Algorithm + origin filter */}
        <div className="algorithm-switcher" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <span className="text-xs text-muted-foreground mr-1">{t("Джерело:")}</span>
          {(['for_you', 'all', 'analysis', 'book'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              className={`btn-choice btn-sm ${originFilter === opt ? 'active' : ''}`}
              onClick={() => setOriginFilter(opt)}
            >
              {opt === 'for_you' ? t("Для вас") : opt === 'all' ? t("Усі") : opt === 'analysis' ? t("З партій") : t("З книг")}
            </button>
          ))}
          {themeFilter && (
            <button
              type="button"
              className="btn-choice btn-sm active"
              aria-label={`${t("Прибрати фільтр теми")} ${t(themeLabel(themeFilter))}`}
              onClick={() => setThemeFilter(null)}
            >
              {t("Тема:") + " "}{t(themeLabel(themeFilter))} ✕
            </button>
          )}
          <span className="text-xs text-muted-foreground ml-2 mr-1">{t("Алгоритм:")}</span>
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
            {t("Лейтнер (5 рівнів)")}
          </button>
        </div>
      </div>

      <MyTrainers onChange={() => setTrainerLinksVersion((v) => v + 1)} />

      <MyAssignments
        key={trainerLinksVersion}
        onPick={(theme) => {
          setOriginFilter('all')
          setThemeFilter(theme)
        }}
      />

      {loading ? (
        <div className="p-8 text-center text-muted-foreground">{t("Завантаження вправ…")}</div>
      ) : loadError ? (
        <div className="alert alert-error" role="alert">
          <XCircle className="w-5 h-5 flex-shrink-0" />
          <div>
            <strong>{loadError}</strong>
            <p className="text-sm mt-1">{t("Перевірте з’єднання та спробуйте ще раз.")}</p>
            <button type="button" className="btn btn-secondary btn-sm mt-2" onClick={() => loadPuzzles()}>
              {t("Повторити")}
            </button>
          </div>
        </div>
      ) : puzzles.length === 0 ? (
        <div className="empty-state p-8">
          <Sparkles className="w-12 h-12 empty-icon" />
          <h3>{t("Усі вправи на сьогодні розв’язано!")}</h3>
          <p>{t("Імпортуйте нові партії або повертайтесь згідно з графіком інтервальних повторень.")}</p>
        </div>
      ) : (
        <div className="puzzle-solve-layout">
          <div className="puzzle-board-area">
            <div className="puzzle-turn-indicator">
              {t("Хід") + " "}{turn === 'w' ? t("⚪ Білих") : t("⚫ Чорних")}{" " + t("— знайдіть найкраще рішення")}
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
                {t("Вправа") + " "}{currentIdx + 1}{" " + t("з") + " "}{puzzles.length}
              </span>
              <span className="puzzle-difficulty">
                {t("Складність:") + " "}{'★'.repeat(currentPuzzle.difficulty)}
              </span>
            </div>

            {(currentPuzzle.title || (currentPuzzle.theme && currentPuzzle.theme !== 'quiet')) && (
              <div className="puzzle-book-meta">
                {currentPuzzle.title && <strong>{currentPuzzle.title}</strong>}
                {currentPuzzle.theme && currentPuzzle.theme !== 'quiet' && <span>{t("Тема:") + " "}{t(themeLabel(currentPuzzle.theme))}</span>}
              </div>
            )}

            {solvedState === 'idle' && (
              <div className="puzzle-prompt">
                <p>{stepNotice || t("Зробіть хід на дошці для розв’язання вправи.")}</p>
              </div>
            )}

            {solvedState === 'wrong' && (
              <div className="puzzle-result wrong">
                <XCircle className="w-6 h-6 mr-2 text-red-400" />
                <div>
                  <strong>{t("Неправильний хід!")}</strong>
                  <p className="text-sm">{t("Спробуйте ще раз або проаналізуйте позицію.")}</p>
                </div>
              </div>
            )}

            {solvedState === 'correct' && (
              <div className="puzzle-result correct">
                <CheckCircle2 className="w-6 h-6 mr-2 text-emerald-400" />
                <div>
                  <strong>{t("Блискуче! Хід правильний.")}</strong>
                  {nextReviewDate && (
                    <p className="text-sm text-emerald-300">
                      {t("Наступне повторення заплановано на:") + " "}{nextReviewDate}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* SM-2 Anki 4-button grading */}
            {solvedState === 'correct' && algorithm === 'sm2' && !ratingSubmitted && (
              <div className="sm2-grading-box mt-4">
                <span className="sm2-title">{t("Оцініть легкість пригадування:")}</span>
                <div className="sm2-buttons-grid">
                  <button
                    type="button"
                    className="btn-sm2 again"
                    onClick={() => handleSM2Rating('again')}
                  >
                    <span>{t("Знову")}</span>
                    <small>{t("1 день")}</small>
                  </button>
                  <button
                    type="button"
                    className="btn-sm2 hard"
                    onClick={() => handleSM2Rating('hard')}
                  >
                    <span>{t("Важко")}</span>
                    <small>{t("3 дні")}</small>
                  </button>
                  <button
                    type="button"
                    className="btn-sm2 good"
                    onClick={() => handleSM2Rating('good')}
                  >
                    <span>{t("Добре")}</span>
                    <small>{t("6 днів")}</small>
                  </button>
                  <button
                    type="button"
                    className="btn-sm2 easy"
                    onClick={() => handleSM2Rating('easy')}
                  >
                    <span>{t("Легко")}</span>
                    <small>{t("15+ днів")}</small>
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
                {t("Наступна вправа") + " "}<ChevronRight className="w-4 h-4 ml-1" />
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
            {t("Календар повторень (Всього на обліку:") + " "}{schedule.total})
          </h3>
          <div className="buckets-grid">
            <div className="bucket-card">
              <span className="bucket-name">{t("Прострочено")}</span>
              <span className="bucket-count text-red-400">{schedule.buckets.overdue.length}</span>
            </div>
            <div className="bucket-card">
              <span className="bucket-name">{t("Сьогодні")}</span>
              <span className="bucket-count text-orange-400">{schedule.buckets.today.length}</span>
            </div>
            <div className="bucket-card">
              <span className="bucket-name">{t("Завтра")}</span>
              <span className="bucket-count text-yellow-400">{schedule.buckets.tomorrow.length}</span>
            </div>
            <div className="bucket-card">
              <span className="bucket-name">{t("Цього тижня")}</span>
              <span className="bucket-count text-blue-400">{schedule.buckets.this_week.length}</span>
            </div>
            <div className="bucket-card">
              <span className="bucket-name">{t("Пізніше")}</span>
              <span className="bucket-count text-emerald-400">{schedule.buckets.later.length}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
