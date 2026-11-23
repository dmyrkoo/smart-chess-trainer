import { useCallback, useEffect, useMemo, useState } from 'react'
import { Chess, type Color, type Square } from 'chess.js'
import {
  ArrowLeft,
  ArrowRight,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  FileUp,
  History,
  LoaderCircle,
  Palette,
  Search,
  Swords,
  Trophy,
  Upload,
  X,
} from 'lucide-react'
import { Board } from './Board'
import { Piece } from './Piece'
import type { Session, GameSummary, PuzzleView, StudentProgress } from '../shared/sct-types'

// ── API helper ───────────────────────────────────────────────────

async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch(
    `/api${path}`,
    data === undefined
      ? { cache: 'no-store' }
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        },
  )
  const body = (await response.json()) as T & { error?: string }
  if (!response.ok)
    throw new Error(body.error || "Помилка зв'язку. Спробуйте ще раз.")
  return body as T
}

// ── App ──────────────────────────────────────────────────────────

export function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Navigation
  const [panel, setPanel] = useState<
    'import' | 'games' | 'analyze' | 'puzzles' | 'trainer'
  >('import')

  // Theme
  const [theme, setTheme] = useState(0)

  // Import state
  const [pgnText, setPgnText] = useState('')
  const [importColor, setImportColor] = useState<'w' | 'b'>('w')
  const [importResult, setImportResult] = useState<GameSummary | null>(null)

  // Games list
  const [games, setGames] = useState<GameSummary[]>([])
  const [selectedGame, setSelectedGame] = useState<GameSummary | null>(null)

  // Game review
  const [reviewMoves, setReviewMoves] = useState<
    { san: string; uci: string; category?: string }[]
  >([])
  const [reviewIndex, setReviewIndex] = useState<number | null>(null)

  // FEN analysis
  const [fenInput, setFenInput] = useState('')
  const [fenResult, setFenResult] = useState<{
    fen: string
    score_cp: number
    best_move: string | null
    cached: boolean
  } | null>(null)

  // Puzzles
  const [puzzles, setPuzzles] = useState<PuzzleView[]>([])
  const [currentPuzzle, setCurrentPuzzle] = useState<PuzzleView | null>(null)
  const [puzzleAnswer, setPuzzleAnswer] = useState<string | null>(null)

  // Trainer state
  const [students, setStudents] = useState<
    { student_id: string; student_name: string; assigned_at: number; expires_at: number }[]
  >([])
  const [selectedStudentProgress, setSelectedStudentProgress] = useState<StudentProgress | null>(null)
  const [newStudentId, setNewStudentId] = useState('')

  // Board state for review
  const reviewFen = useMemo(() => {
    if (!selectedGame) return new Chess().fen()
    const chess = new Chess()
    try {
      if (selectedGame.pgn) chess.loadPgn(selectedGame.pgn)
      if (reviewIndex !== null) {
        while (chess.history().length > reviewIndex) chess.undo()
      }
    } catch {
      /* invalid pgn */
    }
    return chess.fen()
  }, [selectedGame, reviewIndex])

  const boardFen = useMemo(() => {
    if (currentPuzzle) return currentPuzzle.fen
    if (fenResult) return fenResult.fen
    return reviewFen
  }, [currentPuzzle, fenResult, reviewFen])

  // ── Init ───────────────────────────────────────────────────────
  useEffect(() => {
    let live = true
    api<Session>('/session', {})
      .then((s) => {
        if (!live) return
        setSession(s)
        setReady(true)
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
    return () => {
      live = false
    }
  }, [])

  // ── Helpers ────────────────────────────────────────────────────
  const run = async (task: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // ── Load games ─────────────────────────────────────────────────
  const loadGames = useCallback(() => {
    if (!ready) return
    api<GameSummary[]>('/games')
      .then(setGames)
      .catch(() => {})
  }, [ready])

  useEffect(() => {
    if (panel === 'games') loadGames()
  }, [panel, loadGames])

  // ── Import PGN ─────────────────────────────────────────────────
  const handleImport = () =>
    run(async () => {
      const result = await api<GameSummary>('/games/import', {
        pgn: pgnText,
        color: importColor,
      })
      setImportResult(result)
      setPgnText('')
    })

  // ── Analyze FEN ────────────────────────────────────────────────
  const handleAnalyzeFen = () =>
    run(async () => {
      const result = await api<{
        fen: string
        score_cp: number
        best_move: string | null
        cached: boolean
      }>('/positions/analyze', { fen: fenInput })
      setFenResult(result)
    })

  // ── Load puzzles ───────────────────────────────────────────────
  useEffect(() => {
    if (panel === 'puzzles' && ready)
      api<PuzzleView[]>('/puzzles/due')
        .then(setPuzzles)
        .catch(() => {})
  }, [panel, ready])

  // ── Load trainer students ──────────────────────────────────────
  useEffect(() => {
    if (panel === 'trainer' && ready && session?.role === 'trainer') {
      api<{ student_id: string; student_name: string; assigned_at: number; expires_at: number }[]>(
        '/trainer/students',
      )
        .then(setStudents)
        .catch(() => {})
    }
  }, [panel, ready, session])

  // ── Open game detail ───────────────────────────────────────────
  const openGame = (game: GameSummary) => {
    setSelectedGame(game)
    setReviewIndex(null)
    // Load moves with classifications
    api<{ san: string; uci: string; category?: string }[]>(
      `/games/${game.id}/moves`,
    )
      .then(setReviewMoves)
      .catch(() => setReviewMoves([]))
  }

  const signIn = `/auth/freebuff/signin?returnTo=${encodeURIComponent(location.pathname + location.search)}`
  const moveCount = reviewMoves.length

  // ── Render ─────────────────────────────────────────────────────
  return (
    <div className={`app theme-${theme} setup`}>
      {/* Sidebar */}
      <aside className="sidebar">
        <a
          className="brand"
          href="/"
          onClick={(e) => {
            e.preventDefault()
            setSelectedGame(null)
            setCurrentPuzzle(null)
            setFenResult(null)
            setPanel('import')
          }}
        >
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <path d="M9 7h6v6h3V7h4v6h3V7h6v12l-5 5v8H14v-8l-5-5zM11 34h18" />
          </svg>
          <span>
            sct<span className="brand-period">.</span>
          </span>
        </a>
        <nav aria-label="Головна навігація">
          <button
            className={panel === 'import' ? 'nav-item selected' : 'nav-item'}
            onClick={() => setPanel('import')}
          >
            <Upload size={19} />
            Імпорт
            <ArrowRight className="nav-arrow" size={16} />
          </button>
          <button
            className={panel === 'games' ? 'nav-item selected' : 'nav-item'}
            onClick={() => setPanel('games')}
          >
            <History size={19} />
            Мої партії
          </button>
          <button
            className={panel === 'analyze' ? 'nav-item selected' : 'nav-item'}
            onClick={() => setPanel('analyze')}
          >
            <Search size={19} />
            Аналіз FEN
          </button>
          <button
            className={panel === 'puzzles' ? 'nav-item selected' : 'nav-item'}
            onClick={() => setPanel('puzzles')}
          >
            <Swords size={19} />
            Вправи
          </button>
          {session?.role === 'trainer' && (
            <button
              className={
                panel === 'trainer' ? 'nav-item selected' : 'nav-item'
              }
              onClick={() => setPanel('trainer')}
            >
              <Trophy size={19} />
              Прогрес учнів
            </button>
          )}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => {}}>
            <CircleHelp size={18} />
            Довідка
          </button>
          <div className="account">
            <div className="account-avatar">
              {(session?.name || 'Г').slice(0, 1)}
            </div>
            <div>
              <strong>
                {session?.signedIn ? session.name : 'Гість'}
              </strong>
              {session?.signedIn ? (
                <form method="post" action="/auth/freebuff/signout">
                  <button>Вийти</button>
                </form>
              ) : session?.authEnabled ? (
                <a href={signIn}>
                  Увійти через Freebuff <ArrowRight size={12} />
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main>
        <header className="page-header">
          <div>
            <h1>
              {panel === 'import'
                ? 'Імпорт партії'
                : panel === 'games'
                  ? 'Мої партії'
                  : panel === 'analyze'
                    ? 'Аналіз позиції'
                    : panel === 'puzzles'
                      ? 'Вправи'
                      : 'Прогрес учнів'}
            </h1>
          </div>
          <div className="header-actions">
            <span className="quiet-badge">
              <i /> Smart Chess Trainer
            </span>
            <button
              className="icon-button"
              aria-label="Змінити кольори дошки"
              title="Змінити кольори дошки"
              onClick={() => setTheme((theme + 1) % 3)}
            >
              <Palette size={19} />
            </button>
          </div>
        </header>

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button
              className="icon-button"
              aria-label="Закрити помилку"
              onClick={() => setError('')}
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="game-layout">
          {/* Board column */}
          <section className="board-column" aria-label="Дошка">
            <Board
              fen={boardFen}
              pgn=""
              orientation={
                panel === 'import'
                  ? importColor
                  : selectedGame?.owner_color === 'b'
                    ? 'b'
                    : currentPuzzle
                      ? ((currentPuzzle.fen.split(' ')[1] === 'w'
                          ? 'w'
                          : 'b') as Color)
                      : 'w'
              }
              turn={(boardFen.split(' ')[1] || 'w') as Color}
              enabled={!!currentPuzzle && !puzzleAnswer}
              onMove={(from: Square, to: Square) => {
                if (!currentPuzzle) return
                const uci = `${from}${to}`
                setPuzzleAnswer(uci)
                run(async () => {
                  await api(`/puzzles/${currentPuzzle.id}/attempt`, {
                    answer: uci,
                  })
                })
              }}
            />
            <div className="board-footer">
              <span>
                {currentPuzzle
                  ? puzzleAnswer
                    ? puzzleAnswer === currentPuzzle.correct_move
                      ? '✓ Правильно!'
                      : `✗ Правильний хід: ${currentPuzzle.correct_move}`
                    : 'Знайдіть найкращий хід'
                  : fenResult
                    ? `Оцінка: ${fenResult.score_cp > 0 ? '+' : ''}${(fenResult.score_cp / 100).toFixed(1)}${fenResult.cached ? ' (кеш)' : ''}`
                    : selectedGame
                      ? reviewIndex !== null
                        ? `Хід ${Math.ceil((reviewIndex + 1) / 2)}`
                        : selectedGame.status === 'complete'
                          ? 'Аналіз завершено'
                          : selectedGame.status
                      : ''}
              </span>
            </div>
          </section>

          {/* Side panel */}
          <aside className="game-panel">
            {/* Import panel */}
            {panel === 'import' && (
              <>
                <div className="panel-heading">
                  <h2>Імпорт PGN</h2>
                  <span className="panel-emblem">
                    <FileUp size={19} />
                  </span>
                </div>
                <div className="new-game-controls">
                  <div className="control-label">
                    PGN партії (UC-01, до 10 МБ)
                  </div>
                  <textarea
                    name="pgn"
                    autoComplete="off"
                    spellCheck={false}
                    style={{
                      width: '100%',
                      minHeight: '120px',
                      border: '1px solid var(--line)',
                      borderRadius: '7px',
                      padding: '10px',
                      fontFamily: 'monospace',
                      fontSize: '11px',
                      resize: 'vertical',
                      background: '#f6f7ef',
                    }}
                    placeholder="Вставте PGN тут…"
                    value={pgnText}
                    onChange={(e) => setPgnText(e.target.value)}
                  />
                  <div className="side-controls">
                    <span>Ваш колір</span>
                    <div role="group" aria-label="Колір гравця">
                      <button
                        className={importColor === 'w' ? 'chosen' : ''}
                        onClick={() => setImportColor('w')}
                        aria-label="Білі"
                      >
                        <Piece type="k" color="w" />
                      </button>
                      <button
                        className={importColor === 'b' ? 'chosen' : ''}
                        onClick={() => setImportColor('b')}
                        aria-label="Чорні"
                      >
                        <Piece type="k" color="b" />
                      </button>
                    </div>
                  </div>
                  <button
                    className="primary"
                    disabled={busy || !pgnText.trim() || !ready}
                    onClick={handleImport}
                  >
                    {busy ? (
                      <LoaderCircle className="spin" size={18} />
                    ) : (
                      <Upload size={18} />
                    )}
                    Імпортувати та аналізувати
                    <ArrowRight size={17} />
                  </button>
                  {importResult && (
                    <div className="result-card" style={{ marginTop: '16px' }}>
                      <h3>Партію імпортовано</h3>
                      <span>
                        {importResult.move_count} ходів · Статус:{' '}
                        {importResult.status}
                      </span>
                      {importResult.status === 'complete' && (
                        <span>
                          {importResult.blunders} грубих · {importResult.mistakes}{' '}
                          помилок · {importResult.inaccuracies} неточностей ·{' '}
                          {importResult.puzzle_count} вправ
                        </span>
                      )}
                      <button
                        className="primary"
                        onClick={() => {
                          openGame(importResult)
                          setPanel('games')
                        }}
                        style={{ marginTop: '12px' }}
                      >
                        Переглянути <ArrowRight size={16} />
                      </button>
                    </div>
                  )}
                  <span
                    className="quiet-badge"
                    style={{ marginTop: '12px', fontSize: '9px' }}
                  >
                    <i
                      style={{
                        background: '#c5a048',
                        width: '5px',
                        height: '5px',
                        borderRadius: '50%',
                      }}
                    />
                    Демонстраційний аналіз
                  </span>
                </div>
              </>
            )}

            {/* Games list */}
            {panel === 'games' && !selectedGame && (
              <>
                <div className="panel-heading">
                  <h2>Мої партії</h2>
                  <button
                    className="icon-button"
                    aria-label="Імпортувати"
                    onClick={() => setPanel('import')}
                  >
                    <Upload size={18} />
                  </button>
                </div>
                <div className="history-list">
                  {games.length ? (
                    games.map((g) => (
                      <button
                        className="history-game"
                        key={g.id}
                        onClick={() => openGame(g)}
                      >
                        <div>
                          <strong>
                            {g.owner_color === 'w' ? 'Білі' : 'Чорні'}
                          </strong>
                          <span>
                            {new Date(g.created_at).toLocaleDateString('uk', {
                              month: 'short',
                              day: 'numeric',
                            })}{' '}
                            · {g.move_count} ходів
                          </span>
                        </div>
                        <span className="game-result">
                          {g.status === 'complete'
                            ? `${g.blunders}B ${g.mistakes}M ${g.inaccuracies}I`
                            : g.status}
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    ))
                  ) : (
                    <div className="empty-history">
                      <History size={30} strokeWidth={1.3} />
                      <p>Немає партій</p>
                      <button
                        className="text-button"
                        onClick={() => setPanel('import')}
                      >
                        Імпортувати першу <ArrowRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Game detail with moves */}
            {panel === 'games' && selectedGame && (
              <>
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">
                      {selectedGame.status === 'complete'
                        ? 'Аналіз завершено'
                        : selectedGame.status}
                    </span>
                    <h2>
                      {selectedGame.owner_color === 'w' ? 'Білі' : 'Чорні'} ·{' '}
                      {selectedGame.move_count} ходів
                    </h2>
                  </div>
                  <button
                    className="icon-button"
                    aria-label="Назад"
                    onClick={() => {
                      setSelectedGame(null)
                      setReviewMoves([])
                      loadGames()
                    }}
                  >
                    <ArrowLeft size={18} />
                  </button>
                </div>
                {selectedGame.status === 'complete' && (
                  <div className="stats">
                    <div>
                      <strong>{selectedGame.blunders}</strong>
                      <span>Грубих</span>
                    </div>
                    <div>
                      <strong>{selectedGame.mistakes}</strong>
                      <span>Помилок</span>
                    </div>
                    <div>
                      <strong>{selectedGame.inaccuracies}</strong>
                      <span>Неточн.</span>
                    </div>
                    <div>
                      <strong>{selectedGame.puzzle_count}</strong>
                      <span>Вправ</span>
                    </div>
                  </div>
                )}
                <div className="moves-heading">
                  <span>Ходи</span>
                </div>
                <div className="move-list">
                  {moveCount ? (
                    Array.from(
                      { length: Math.ceil(moveCount / 2) },
                      (_, i) => (
                        <div className="move-row" key={i}>
                          <span>{i + 1}.</span>
                          {[i * 2, i * 2 + 1].map((index) => (
                            <button
                              key={index}
                              disabled={!reviewMoves[index]}
                              className={
                                (reviewIndex ?? moveCount) === index + 1
                                  ? 'current-move'
                                  : ''
                              }
                              style={{
                                color: reviewMoves[index]?.category === 'blunder'
                                  ? '#c0392b'
                                  : reviewMoves[index]?.category === 'mistake'
                                    ? '#d35400'
                                    : reviewMoves[index]?.category === 'inaccuracy'
                                      ? '#c5a048'
                                      : undefined,
                              }}
                              onClick={() =>
                                setReviewIndex(
                                  index + 1 === moveCount
                                    ? null
                                    : index + 1,
                                )
                              }
                            >
                              {reviewMoves[index]?.san || ''}
                            </button>
                          ))}
                        </div>
                      ),
                    )
                  ) : (
                    <div className="empty-moves">
                      <span>Завантаження…</span>
                    </div>
                  )}
                </div>
                <div className="replay-controls">
                  <button
                    className="icon-button"
                    aria-label="На початок"
                    disabled={!moveCount}
                    onClick={() => setReviewIndex(0)}
                  >
                    <ChevronFirst size={19} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Попередній хід"
                    disabled={!moveCount || reviewIndex === 0}
                    onClick={() =>
                      setReviewIndex(Math.max(0, (reviewIndex ?? moveCount) - 1))
                    }
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Наступний хід"
                    disabled={reviewIndex === null}
                    onClick={() =>
                      setReviewIndex(
                        (reviewIndex ?? moveCount) + 1 >= moveCount
                          ? null
                          : (reviewIndex ?? moveCount) + 1,
                      )
                    }
                  >
                    <ChevronRight size={19} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Поточна позиція"
                    disabled={reviewIndex === null}
                    onClick={() => setReviewIndex(null)}
                  >
                    <ChevronLast size={19} />
                  </button>
                </div>
              </>
            )}

            {/* FEN Analysis */}
            {panel === 'analyze' && (
              <>
                <div className="panel-heading">
                  <h2>Аналіз FEN</h2>
                  <span className="panel-emblem">
                    <Search size={19} />
                  </span>
                </div>
                <div className="new-game-controls">
                  <div className="control-label">
                    FEN позиції (UC-02, до 255 символів)
                  </div>
                  <input
                    name="fen"
                    autoComplete="off"
                    spellCheck={false}
                    style={{
                      width: '100%',
                      border: '1px solid var(--line)',
                      borderRadius: '7px',
                      padding: '10px',
                      fontFamily: 'monospace',
                      fontSize: '11px',
                      background: '#f6f7ef',
                    }}
                    placeholder="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
                    value={fenInput}
                    onChange={(e) => setFenInput(e.target.value)}
                    maxLength={255}
                  />
                  <button
                    className="primary"
                    disabled={busy || !fenInput.trim() || !ready}
                    onClick={handleAnalyzeFen}
                    style={{ marginTop: '12px' }}
                  >
                    {busy ? (
                      <LoaderCircle className="spin" size={18} />
                    ) : (
                      <Search size={18} />
                    )}
                    Аналізувати
                  </button>
                  {fenResult && (
                    <div className="result-card" style={{ marginTop: '16px' }}>
                      <h3>
                        {fenResult.score_cp > 0 ? '+' : ''}
                        {(fenResult.score_cp / 100).toFixed(2)}
                      </h3>
                      <span>
                        Найкращий хід: {fenResult.best_move || '—'}
                        {fenResult.cached ? ' · з кешу' : ''}
                      </span>
                    </div>
                  )}
                  <span
                    className="quiet-badge"
                    style={{ marginTop: '12px', fontSize: '9px' }}
                  >
                    <i
                      style={{
                        background: '#c5a048',
                        width: '5px',
                        height: '5px',
                        borderRadius: '50%',
                      }}
                    />
                    Демонстраційний аналіз
                  </span>
                </div>
              </>
            )}

            {/* Puzzles */}
            {panel === 'puzzles' && !currentPuzzle && (
              <>
                <div className="panel-heading">
                  <h2>Вправи</h2>
                  <span className="panel-emblem">
                    <Swords size={19} />
                  </span>
                </div>
                <div className="history-list">
                  {puzzles.length ? (
                    puzzles.map((p) => (
                      <button
                        className="history-game"
                        key={p.id}
                        onClick={() => {
                          setCurrentPuzzle(p)
                          setPuzzleAnswer(null)
                        }}
                      >
                        <div>
                          <strong>
                            {p.category === 'blunder'
                              ? 'Груба помилка'
                              : 'Помилка'}
                          </strong>
                          <span>
                            Хід {p.half_move} · Складність {p.difficulty}
                          </span>
                        </div>
                        <span className="game-result">
                          {p.solved ? "Розв'язано" : 'Нова'}
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    ))
                  ) : (
                    <div className="empty-history">
                      <Swords size={30} strokeWidth={1.3} />
                      <p>Немає вправ</p>
                      <button
                        className="text-button"
                        onClick={() => setPanel('import')}
                      >
                        Імпортуйте партію <ArrowRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Puzzle solving */}
            {panel === 'puzzles' && currentPuzzle && (
              <>
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">
                      {currentPuzzle.category === 'blunder'
                        ? 'Груба помилка'
                        : 'Помилка'}
                    </span>
                    <h2>Вправа</h2>
                  </div>
                  <button
                    className="icon-button"
                    aria-label="Назад"
                    onClick={() => {
                      setCurrentPuzzle(null)
                      setPuzzleAnswer(null)
                    }}
                  >
                    <ArrowLeft size={18} />
                  </button>
                </div>
                <div className="waiting-content">
                  <h3>
                    {puzzleAnswer
                      ? puzzleAnswer === currentPuzzle.correct_move
                        ? '✓ Правильно!'
                        : '✗ Не вірно'
                      : 'Знайдіть найкращий хід'}
                  </h3>
                  {puzzleAnswer &&
                    puzzleAnswer !== currentPuzzle.correct_move && (
                      <span style={{ fontSize: '12px', color: '#929b82' }}>
                        Правильний хід: {currentPuzzle.correct_move}
                      </span>
                    )}
                  {puzzleAnswer && (
                    <button
                      className="primary"
                      style={{ marginTop: '16px' }}
                      onClick={() => {
                        const idx = puzzles.findIndex((p) => p.id === currentPuzzle.id)
                        const nextPuzzle = puzzles[idx + 1] || null
                        setCurrentPuzzle(nextPuzzle)
                        setPuzzleAnswer(null)
                        if (!nextPuzzle) {
                          api<PuzzleView[]>('/puzzles/due').then(setPuzzles).catch(() => {})
                        }
                      }}
                    >
                      {puzzles.findIndex((p) => p.id === currentPuzzle.id) < puzzles.length - 1
                        ? 'Наступна вправа'
                        : 'Завершити тренування'}{' '}
                      <ArrowRight size={16} />
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Trainer progress */}
            {panel === 'trainer' && (
              <>
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">Кабінет тренера (UC-07)</span>
                    <h2>Прогрес учнів</h2>
                  </div>
                  <span className="panel-emblem">
                    <Trophy size={19} />
                  </span>
                </div>

                {selectedStudentProgress ? (
                  <>
                    <div style={{ marginBottom: '12px' }}>
                      <button
                        className="text-button"
                        onClick={() => setSelectedStudentProgress(null)}
                      >
                        <ArrowLeft size={16} /> Назад до списку учнів
                      </button>
                    </div>
                    <h3>{selectedStudentProgress.student_name}</h3>
                    <div className="stats" style={{ marginTop: '12px' }}>
                      <div>
                        <strong>{selectedStudentProgress.accuracy_pct}%</strong>
                        <span>Точність</span>
                      </div>
                      <div>
                        <strong>{selectedStudentProgress.games_count}</strong>
                        <span>Партій</span>
                      </div>
                      <div>
                        <strong>
                          {selectedStudentProgress.puzzles_solved}/
                          {selectedStudentProgress.puzzles_total}
                        </strong>
                        <span>Вправ</span>
                      </div>
                      <div>
                        <strong>{selectedStudentProgress.avg_attempts}</strong>
                        <span>Сер. спроб</span>
                      </div>
                    </div>
                    <div className="result-card" style={{ marginTop: '16px' }}>
                      <h4>Динаміка тренування</h4>
                      <span>
                        Покращення якості ходів: +{selectedStudentProgress.improvement_trend}%
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="new-game-controls" style={{ marginBottom: '16px' }}>
                      <div className="control-label">Прив'язати нового учня (UC-07)</div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          name="studentId"
                          autoComplete="off"
                          spellCheck={false}
                          style={{
                            flex: 1,
                            border: '1px solid var(--line)',
                            borderRadius: '7px',
                            padding: '8px',
                            fontSize: '12px',
                            background: '#f6f7ef',
                          }}
                          placeholder="Введіть ID учня…"
                          value={newStudentId}
                          onChange={(e) => setNewStudentId(e.target.value)}
                        />
                        <button
                          className="primary"
                          disabled={busy || !newStudentId.trim()}
                          onClick={() =>
                            run(async () => {
                              await api('/trainer/link', { student_id: newStudentId })
                              setNewStudentId('')
                              const list = await api<
                                {
                                  student_id: string
                                  student_name: string
                                  assigned_at: number
                                  expires_at: number
                                }[]
                              >('/trainer/students')
                              setStudents(list)
                            })
                          }
                        >
                          Додати
                        </button>
                      </div>
                    </div>

                    <div className="history-list">
                      {students.length ? (
                        students.map((s) => (
                          <button
                            className="history-game"
                            key={s.student_id}
                            onClick={() =>
                              run(async () => {
                                const prog = await api<StudentProgress>(
                                  `/trainer/students/${s.student_id}/progress`,
                                )
                                setSelectedStudentProgress(prog)
                              })
                            }
                          >
                            <div>
                              <strong>{s.student_name}</strong>
                              <span>
                                Активний до:{' '}
                                {new Date(s.expires_at).toLocaleDateString('uk', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </span>
                            </div>
                            <ChevronRight size={16} />
                          </button>
                        ))
                      ) : (
                        <div className="empty-history">
                          <Trophy size={30} strokeWidth={1.3} />
                          <p>Немає закріплених учнів</p>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  )
}
