import { formatUkNumber, formatUkPercent, pluralUk } from '../lib/format-uk'
import { useEffect, useLayoutEffect, useState, useMemo, useCallback, useRef } from 'react'
import { Chess, type Square } from 'chess.js'
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Eye,
  EyeOff,
  Flame,
  AlertTriangle,
  Sparkles,
  LoaderCircle,
  RefreshCw,
  ArrowUpDown,
  Volume2,
  VolumeX,
  Copy,
  Check,
  ExternalLink,
  Clock,
  Download,
} from 'lucide-react'
import { Board } from '../Board'
import { EvalBar } from './EvalBar'
import { EvalChart } from './EvalChart'
import type { GameSummary, GameAnalysisStatus, MoveCategory } from '../../shared/sct-types'
import { safeJson } from '../lib/safe-json'
import { isSoundMuted, setSoundMuted, playChessSound, soundKindForSan } from '../lib/sound'
import { detectEcoOpening } from '../../shared/eco'
import type { EvalResult } from '../../shared/eval-adapter'
import { analyseLocally, useLocalEngineSetting, LOCAL_ENGINE_FALLBACK_MESSAGE } from '../lib/stockfish-engine'
import { LocalEngineToggle } from './LocalEngineToggle'

const CATEGORY_LABEL: Record<MoveCategory, string> = {
  blunder: 'Зівок',
  mistake: 'Помилка',
  inaccuracy: 'Неточність',
  good: 'Добрий хід',
  excellent: 'Найкращий',
  book: 'Теорія',
}

// Pawn units with a decimal comma and an explicit plus sign.
function formatPawns(cp: number, digits: 1 | 2): string {
  return `${cp > 0 ? '+' : ''}${formatUkNumber(cp / 100, digits)}`
}

function positionScore(cp: number, digits: 1 | 2): string {
  if (Math.abs(cp) < 9000) return formatPawns(cp, digits)
  const side = cp > 0 ? 'білі' : 'чорні'
  const distance = Math.round((10000 - Math.abs(cp)) / 100)
  return distance > 0
    ? `${side} ставлять мат в ${pluralUk(distance, ['хід', 'ходи', 'ходів'])}`
    : `мат, виграли ${side}`
}

// Show an engine UCI move in SAN for the given position; falls back to UCI.
function uciToSan(fen: string | undefined, uci: string | null | undefined): string {
  if (!uci) return '—'
  if (!fen) return uci
  try {
    const board = new Chess(fen.split(' ').length < 6 ? `${fen} 0 1` : fen)
    return board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return uci
  }
}

export interface GameReviewPanelProps {
  beforeHalfMove?: number
  game: GameSummary
  onBack: () => void
  onSolvePuzzles?: () => void
}

interface ReviewMove {
  id: string
  half_move: number
  san: string
  uci: string
  category?: MoveCategory
  eval_loss?: number
  eval_cp?: number | null
  best_move?: string | null
  fen_before?: string
  explanation?: string | null
}

function bestMoveForPosition(fen: string, nextMove?: ReviewMove): string | null {
  if (!nextMove?.fen_before || !nextMove.best_move) return null
  const positionKey = (value: string) => value.split(' ', 4).join(' ')
  return positionKey(fen) === positionKey(nextMove.fen_before) ? nextMove.best_move : null
}

export function GameReviewPanel({ game, beforeHalfMove, onBack, onSolvePuzzles }: GameReviewPanelProps) {
  const [moves, setMoves] = useState<ReviewMove[]>([])
  const position = useRef<HTMLDivElement>(null)
  const [currentIndex, setCurrentIndex] = useState<number | null>(null)
  const [autoplay, setAutoplay] = useState(false)
  const [showBestMove, setShowBestMove] = useState(true)
  const [flipped, setFlipped] = useState(false)
  const [muted, setMuted] = useState(() => isSoundMuted())
  const [copiedFen, setCopiedFen] = useState(false)
  const [analysisStatus, setAnalysisStatus] = useState<GameAnalysisStatus | null>(null)
  const [movesError, setMovesError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [localEngine, setLocalEngine] = useLocalEngineSetting()
  const [localEval, setLocalEval] = useState<(EvalResult & { fen: string }) | null>(null)
  const [localPending, setLocalPending] = useState(false)
  const [localNotice, setLocalNotice] = useState('')

  const loadMoves = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${game.id}/moves`)
      const data = (await res.json()) as ReviewMove[] & { error?: string }
      if (!res.ok) throw new Error(data.error || 'Не вдалося завантажити ходи.')
      setMoves(Array.isArray(data) ? data : [])
      // Apply the puzzle target once. Index -1 denotes the starting position.
      setCurrentIndex((prev) => {
        if (!Array.isArray(data) || !data.length) return null
        if (prev === null) {
          const index = data.findIndex((move) => move.half_move === beforeHalfMove)
          return index < 0 ? 0 : index - 1
        }
        return Math.min(prev, data.length - 1)
      })
      setMovesError('')
    } catch (err) {
      setMovesError((err as Error).message)
    }
  }, [game.id, beforeHalfMove])

  const hasMoves = moves.length > 0
  useLayoutEffect(() => {
    if (beforeHalfMove == null || !hasMoves) return
    position.current?.focus({ preventScroll: true })
    position.current?.scrollIntoView({ block: 'center' })
  }, [beforeHalfMove, hasMoves])

  // Fetch moves and poll analysis status until complete/failed (QR-01).
  useEffect(() => {
    let active = true
    let timer: number | undefined

    void loadMoves()

    const poll = async () => {
      try {
        const res = await fetch(`/api/games/${game.id}/status`)
        const data = (await res.json()) as GameAnalysisStatus & { error?: string }
        if (!active) return
        if (!res.ok) throw new Error(data.error || 'Не вдалося отримати статус аналізу.')
        if (data.status === 'complete') await loadMoves()
        if (!active) return
        setAnalysisStatus(data)
        if (data.status === 'complete' || data.status === 'failed') return
        timer = window.setTimeout(poll, 1000)
      } catch {
        if (active) timer = window.setTimeout(poll, 2000)
      }
    }

    void poll()
    return () => {
      active = false
      if (timer) window.clearTimeout(timer)
    }
  }, [game.id, loadMoves, refreshKey])

  const retryAnalysis = async () => {
    setMovesError('')
    try {
      const res = await fetch(`/api/games/${game.id}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!res.ok) {
        const data = await safeJson<Record<string, never>>(res, 'Не вдалося повторити аналіз.')
        throw new Error(data.error || 'Не вдалося повторити аналіз.')
      }
      setRefreshKey((key) => key + 1)
    } catch (err) {
      setMovesError((err as Error).message)
    }
  }

  // Board state at currentIndex
  const { currentFen, currentScoreCp, currentBestMove } = useMemo(() => {
    const replay = new Chess()
    // Games may start from a SetUp FEN (e.g. a study fragment on Black's move).
    // Replay from the stored position instead of the standard initial board.
    const startFen = moves?.[0]?.fen_before
    if (startFen) {
      try {
        replay.load(`${startFen} 0 1`)
      } catch {
        // Fall back to the standard initial position on a malformed FEN.
      }
    }
    if (moves.length === 0 || currentIndex === null || currentIndex < 0) {
      const currentFen = replay.fen()
      return {
        currentFen,
        currentScoreCp: null,
        currentBestMove: bestMoveForPosition(currentFen, moves[0]),
      }
    }

    const safeIndex = Math.min(currentIndex, moves.length - 1)
    for (let i = 0; i <= safeIndex; i++) {
      try {
        replay.move(moves[i].san)
      } catch {
        // Fallback to uci if san fails
        const uci = moves[i].uci
        if (uci && uci.length >= 4) {
          replay.move({
            from: uci.slice(0, 2) as Square,
            to: uci.slice(2, 4) as Square,
            promotion: uci[4],
          })
        }
      }
    }

    const currentFen = replay.fen()
    return {
      currentFen,
      currentScoreCp: moves[safeIndex].eval_cp ?? null,
      // The next row has the recommendation for the board after this move.
      currentBestMove: bestMoveForPosition(currentFen, moves[safeIndex + 1]),
    }
  }, [moves, currentIndex])

  // Optional in-browser Stockfish for the displayed position only (zero server load).
  useEffect(() => {
    if (!localEngine) {
      setLocalEval(null)
      setLocalNotice('')
      return
    }
    let cancelled = false
    setLocalPending(true)
    setLocalNotice('')
    const timer = setTimeout(() => {
      analyseLocally(currentFen)
        .then((res) => {
          if (!cancelled) setLocalEval({ ...res, fen: currentFen })
        })
        .catch(() => {
          if (!cancelled) {
            setLocalEval(null)
            setLocalNotice(LOCAL_ENGINE_FALLBACK_MESSAGE)
          }
        })
        .finally(() => {
          if (!cancelled) setLocalPending(false)
        })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [localEngine, currentFen])

  const localForCurrent = localEngine && localEval?.fen === currentFen ? localEval : null
  const serverScore = analysisStatus?.status === 'complete' ? currentScoreCp : null
  const shownScoreCp = localForCurrent ? localForCurrent.score_cp : serverScore
  const shownBestMove = localForCurrent ? localForCurrent.best_move : currentBestMove

  // Navigation handlers. The window keydown listener is re-bound in an effect
  // (after paint), so a key pressed right after the moves arrive could reach a
  // handler created while the list was still empty. Reading the length from a
  // ref synced before paint keeps every handler current.
  const movesLength = useRef(0)
  useLayoutEffect(() => {
    movesLength.current = moves.length
  }, [moves.length])
  const goFirst = useCallback(() => setCurrentIndex(0), [])
  const goPrev = useCallback(
    () => setCurrentIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : 0)),
    [],
  )
  const goNext = useCallback(
    () =>
      setCurrentIndex((prev) =>
        prev !== null ? Math.min(movesLength.current - 1, prev + 1) : 0,
      ),
    [],
  )
  const goLast = useCallback(() => {
    const n = movesLength.current
    // Never clear the selection: an empty list keeps whatever is shown.
    setCurrentIndex((prev) => (n > 0 ? n - 1 : prev))
  }, [])
  const toggleAutoplay = useCallback(() => setAutoplay((prev) => !prev), [])

  // Autoplay timer
  useEffect(() => {
    if (!autoplay) return
    const timer = setInterval(() => {
      setCurrentIndex((prev) => {
        if (prev === null) return 0
        if (prev >= moves.length - 1) {
          setAutoplay(false)
          return prev
        }
        return prev + 1
      })
    }, 1200)
    return () => clearInterval(timer)
  }, [autoplay, moves.length])

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable || target.closest('dialog[open]') ||
          (e.key === ' ' && target.closest('button, a, select')))
      ) {
        return
      }

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault()
          setAutoplay(false)
          goPrev()
          break
        case 'ArrowRight':
          e.preventDefault()
          setAutoplay(false)
          goNext()
          break
        case 'Home':
        case 'ArrowUp':
          e.preventDefault()
          setAutoplay(false)
          goFirst()
          break
        case 'End':
        case 'ArrowDown':
          e.preventDefault()
          setAutoplay(false)
          goLast()
          break
        case ' ':
          e.preventDefault()
          toggleAutoplay()
          break
        case 'f':
        case 'F':
          e.preventDefault()
          setFlipped((prev) => !prev)
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [goPrev, goNext, goFirst, goLast, toggleAutoplay])

  // Play move/capture/check sound when stepping through moves
  useEffect(() => {
    if (currentIndex === null || !moves[currentIndex]) return
    playChessSound(soundKindForSan(moves[currentIndex].san))
  }, [currentIndex, moves])

  const ecoOpening = useMemo(
    () => detectEcoOpening(moves.slice(0, 12).map((m) => m.san)),
    [moves],
  )
  const boardOrientation = flipped
    ? game.owner_color === 'w'
      ? 'b'
      : 'w'
    : game.owner_color

  // Chart points
  const chartPoints = useMemo(
    () =>
      moves.map((m) => ({
        halfMove: m.half_move,
        san: m.san,
        evalCp: m.eval_cp ?? 0,
        category: m.category,
      })),
    [moves],
  )

  const currentMove = currentIndex !== null ? moves[currentIndex] : null

  const bestBefore = uciToSan(currentMove?.fen_before, currentMove?.best_move)
  const explanation = currentMove?.explanation && bestBefore.endsWith('#') && !currentMove.san.endsWith('#')
    ? `Пропущено мат в 1 хід — ${bestBefore}.`
    : currentMove?.explanation && currentMove.best_move && serverScore !== null && Math.abs(serverScore) >= 9000
      ? `Краще було зіграти ${bestBefore}.`
      : currentMove?.explanation

  // Group moves into full-move rows by half-move number. A SetUp game may
  // begin on Black's move, so a row can have only the black cell filled.
  const moveRows = useMemo(() => {
    const rows: Array<{
      number: number
      white?: { move: ReviewMove; index: number }
      black?: { move: ReviewMove; index: number }
    }> = []
    moves.forEach((move, index) => {
      const number = Math.ceil(move.half_move / 2)
      let row = rows[rows.length - 1]
      if (!row || row.number !== number) {
        row = { number }
        rows.push(row)
      }
      if (move.half_move % 2 === 1) row.white = { move, index }
      else row.black = { move, index }
    })
    return rows
  }, [moves])

  return (
    <div className="game-review-layout">
      {/* Top summary bar */}
      <div className="review-topbar">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          ← До списку партій
        </button>
        <div className="review-stats-pills">
          {ecoOpening && (
            <span className="stat-pill" title={`${ecoOpening.code}: ${ecoOpening.name}`}>
              {ecoOpening.code} · {ecoOpening.name}
            </span>
          )}
          <span className="stat-pill blunder">
            <Flame className="w-3.5 h-3.5 mr-1" /> {pluralUk(game.blunders, ['зівок', 'зівки', 'зівків'])}
          </span>
          <span className="stat-pill mistake">
            <AlertTriangle className="w-3.5 h-3.5 mr-1" /> {pluralUk(game.mistakes, ['помилка', 'помилки', 'помилок'])}
          </span>
          {game.puzzle_count > 0 && onSolvePuzzles && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onSolvePuzzles}
            >
              <Sparkles className="w-3.5 h-3.5 mr-1" /> Тренувати тактику ({game.puzzle_count})
            </button>
          )}
        </div>
      </div>

      {/* Analysis progress / failure (QR-01, FR-08) */}
      {analysisStatus?.status === 'queued' && (
        <div className="alert alert-info" role="status" aria-live="polite">
          <Clock className="w-5 h-5 flex-shrink-0" />
          <span>Партія у черзі на аналіз…</span>
        </div>
      )}
      {analysisStatus?.status === 'analyzing' && (
        <div className="alert alert-info" role="status" aria-live="polite">
          <LoaderCircle className="w-5 h-5 flex-shrink-0 animate-spin" />
          <span>
            Аналізуємо партію… {analysisStatus.positions_evaluated}/{analysisStatus.positions_total} позицій
            {analysisStatus.positions_total > 0 &&
              ` (${formatUkPercent((analysisStatus.positions_evaluated / analysisStatus.positions_total) * 100, 0)})`}
          </span>
        </div>
      )}

      {analysisStatus?.status === 'failed' && (
        <div className="alert alert-error" role="alert">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <div>
            <strong>Не вдалося завершити аналіз партії.</strong>
            <p className="text-sm mt-1">
              Ходи збережено. Спробуйте повторити аналіз або імпортуйте партію ще раз.
            </p>
            <button type="button" className="btn btn-secondary btn-sm mt-2" onClick={retryAnalysis}>
              <RefreshCw className="w-4 h-4 mr-1" /> Повторити аналіз
            </button>
          </div>
        </div>
      )}

      {movesError && (
        <div className="alert alert-error" role="alert">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{movesError}</span>
        </div>
      )}

      <div className="review-main-area">
        {/* Board with EvalBar beside it */}
        <div ref={position} tabIndex={-1} className="review-position">
          {currentIndex === -1 && <strong>Початкова позиція</strong>}
          {currentMove && <strong className="mobile-position-label">
            {Math.ceil(currentMove.half_move / 2)}{currentMove.half_move % 2 ? '.' : '…'} {currentMove.san}
          </strong>}
          <div className="board-and-eval-wrapper">
            <EvalBar
              scoreCp={shownScoreCp}
              orientation={boardOrientation}
            />
            <Board
              fen={currentFen}
              pgn=""
              orientation={boardOrientation}
              turn={currentFen.split(' ')[1] === 'w' ? 'w' : 'b'}
              enabled={false}
              bestMove={shownBestMove}
              showBestMove={showBestMove}
              onMove={() => { }}
            />
          </div>
        </div>

        {/* Right sidebar: moves list and controls */}
        <div className="review-sidebar">
          {/* Controls */}
          <div className="review-controls">
            <button
              type="button"
              className="btn-icon"
              title="На початок (ArrowUp)"
              aria-label="На початок"
              onClick={goFirst}
              disabled={currentIndex === 0 || currentIndex === -1}
            >
              <ChevronFirst className="w-5 h-5" />
            </button>
            <button
              type="button"
              className="btn-icon"
              title="Попередній хід (ArrowLeft)"
              aria-label="Попередній хід"
              onClick={goPrev}
              disabled={currentIndex === 0 || currentIndex === -1}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              className={`btn-icon ${autoplay ? 'active' : ''}`}
              title="Автовідтворення (пробіл)"
              aria-label={autoplay ? 'Зупинити' : 'Автовідтворення'}
              onClick={toggleAutoplay}
            >
              {autoplay ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button
              type="button"
              className="btn-icon"
              title="Наступний хід (ArrowRight)"
              aria-label="Наступний хід"
              onClick={goNext}
              disabled={currentIndex === moves.length - 1}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              className="btn-icon"
              title="В кінець (ArrowDown)"
              aria-label="В кінець"
              onClick={goLast}
              disabled={currentIndex === moves.length - 1}
            >
              <ChevronLast className="w-5 h-5" />
            </button>
            <button
              type="button"
              className={`btn-icon ml-auto ${showBestMove ? 'active' : ''}`}
              title="Показати найкращий хід"
              aria-label="Показати найкращий хід"
              onClick={() => setShowBestMove((prev) => !prev)}
            >
              {showBestMove ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
            </button>
            <button
              type="button"
              className={`btn-icon ${flipped ? 'active' : ''}`}
              title="Перевернути дошку (F)"
              aria-label="Перевернути дошку"
              onClick={() => setFlipped((prev) => !prev)}
            >
              <ArrowUpDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              className={`btn-icon ${!muted ? 'active' : ''}`}
              title={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              onClick={() => {
                const next = !muted
                setMuted(next)
                setSoundMuted(next)
              }}
            >
              {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <button
              type="button"
              className="btn-icon"
              title="Копіювати FEN"
              aria-label="Копіювати FEN"
              onClick={() => {
                navigator.clipboard?.writeText(currentFen).catch(() => {})
                setCopiedFen(true)
                setTimeout(() => setCopiedFen(false), 1500)
              }}
            >
              {copiedFen ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
            </button>
            <a
              className="btn-icon"
              title="Відкрити позицію в Lichess"
              aria-label="Відкрити позицію в Lichess"
              href={`https://lichess.org/analysis/${encodeURIComponent(currentFen)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="w-5 h-5" />
            </a>
            <a
              className="btn-icon"
              title="Експорт PGN з анотаціями"
              aria-label="Експорт PGN з анотаціями"
              href={`/api/games/${game.id}/export`}
              download
            >
              <Download className="w-5 h-5" />
            </a>
          </div>

          <LocalEngineToggle enabled={localEngine} onChange={setLocalEngine} />
          {localEngine && (
            <p className="local-engine-note" role="status" data-testid="local-engine-status">
              {localNotice
                ? localNotice
                : localPending || !localForCurrent
                  ? 'Stockfish (локально) аналізує позицію…'
                  : `Після ходу — Stockfish (локально), глибина ${localForCurrent.depth}: ${
                      positionScore(localForCurrent.score_cp, 2)
                    }, кращий хід ${uciToSan(currentFen, localForCurrent.best_move)}`}
            </p>
          )}

          {/* Current move badge & evaluation info */}
          {currentMove && (
            <div className="current-move-card">
              <div className="current-move-header">
                <span className="current-move-san">
                  {Math.ceil(currentMove.half_move / 2)}.
                  {currentMove.half_move % 2 === 0 ? '..' : ''} {currentMove.san}
                </span>
                {currentMove.category && (
                  <span className={`badge badge-${currentMove.category}`}>
                    {CATEGORY_LABEL[currentMove.category]}
                  </span>
                )}
              </div>
              <div className="current-move-details">
                <strong>{currentMove.san.endsWith('#') ? 'Мат' : currentFen.split(' ')[1] === 'w' ? 'Хід білих' : 'Хід чорних'}</strong>
                <span>Оцінка сервера після ходу: <strong>{serverScore !== null
                  ? positionScore(serverScore, 1)
                  : analysisStatus?.status === 'failed' || analysisStatus?.status === 'complete' ? 'недоступна' : 'очікуємо…'}</strong></span>
                {showBestMove && shownBestMove && (
                  <span>Стрілка — продовження: {uciToSan(currentFen, shownBestMove)}</span>
                )}
                {/* For errors the explanation below already states the loss and the better move. */}
                {currentMove.best_move && showBestMove && !currentMove.explanation && (
                  <span className="text-emerald-400">Кращий до ходу: {bestBefore}</span>
                )}
              </div>
              {explanation && (
                <p className="text-sm text-muted-foreground mt-2">{explanation}</p>
              )}
            </div>
          )}

          {/* Moves List table */}
          <div className="moves-list-scroll">
            <div className="moves-table">
              {moveRows.map((row) => {
                const white = row.white
                const black = row.black
                const isWhiteActive = white !== undefined && currentIndex === white.index
                const isBlackActive = black !== undefined && currentIndex === black.index
                return (
                  <div key={row.number} className="moves-row">
                    <span className="move-number">{row.number}.</span>
                    {white ? (
                      <button
                        type="button"
                        className={`move-cell ${isWhiteActive ? 'active' : ''} ${white.move.category ? `cell-${white.move.category}` : ''}`}
                        onClick={() => setCurrentIndex(white.index)}
                      >
                        {white.move.san}
                      </button>
                    ) : (
                      <span className="move-cell empty" />
                    )}
                    {black ? (
                      <button
                        type="button"
                        className={`move-cell ${isBlackActive ? 'active' : ''} ${black.move.category ? `cell-${black.move.category}` : ''}`}
                        onClick={() => setCurrentIndex(black.index)}
                      >
                        {black.move.san}
                      </button>
                    ) : (
                      <span className="move-cell empty" />
                    )}
                    {(isWhiteActive || isBlackActive) && (
                      <button type="button" className="btn btn-secondary btn-sm return-position" onClick={() => {
                        setAutoplay(false)
                        position.current?.focus({ preventScroll: true })
                        position.current?.scrollIntoView({ block: 'center' })
                      }}>
                        До позиції
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Eval chart */}
      {analysisStatus?.status === 'complete' && (
        <EvalChart
          moves={chartPoints}
          currentIndex={currentIndex}
          onSelectMove={(idx) => setCurrentIndex(idx)}
        />
      )}
    </div>
  )
}
