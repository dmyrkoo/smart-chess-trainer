import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CircleHelp,
  GitBranch,
  Repeat,
  History,
  Palette,
  Search,
  ShieldAlert,
  Swords,
  Trophy,
  Upload,
} from 'lucide-react'
import { isDemoHost } from '../shared/demo-host'
import { safeJson } from './lib/safe-json'
import { ImportPanel } from './components/ImportPanel'
import { GamesListPanel } from './components/GamesListPanel'
import { GameReviewPanel } from './components/GameReviewPanel'
import { FenAnalyzePanel } from './components/FenAnalyzePanel'
import { OpeningTreePanel } from './components/OpeningTreePanel'
import { RepertoirePanel } from './components/RepertoirePanel'
import { PuzzlesPanel } from './components/PuzzlesPanel'
import { TrainerPanel } from './components/TrainerPanel'
import { AdminAuditPanel } from './components/AdminAuditPanel'
import { HelpDialog } from './components/HelpDialog'
import type { Session, GameSummary, UserRole } from '../shared/sct-types'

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
  const body = await safeJson<T>(response, "Помилка зв’язку. Спробуйте ще раз.")
  if (!response.ok)
    throw new Error(body.error || "Помилка зв’язку. Спробуйте ще раз.")
  return body as T
}

// ── Navigation model ─────────────────────────────────────────────

type Panel = 'import' | 'games' | 'openings' | 'repertoire' | 'analyze' | 'puzzles' | 'trainer' | 'audit'

const PANEL_META: Record<Panel, { title: string }> = {
  import: { title: 'Імпорт партії' },
  games: { title: 'Мої партії' },
  openings: { title: 'Дерево дебютів' },
  repertoire: { title: 'Репертуар' },
  analyze: { title: 'Аналіз позиції' },
  puzzles: { title: 'Вправи' },
  trainer: { title: 'Прогрес учнів' },
  audit: { title: 'Аудит безпеки' },
}

const NAV_ITEMS: { panel: Panel; label: string; icon: typeof Upload }[] = [
  { panel: 'import', label: 'Імпорт', icon: Upload },
  { panel: 'games', label: 'Мої партії', icon: History },
  { panel: 'openings', label: 'Дебюти', icon: GitBranch },
  { panel: 'repertoire', label: 'Репертуар', icon: Repeat },
  { panel: 'analyze', label: 'Аналіз FEN', icon: Search },
  { panel: 'puzzles', label: 'Вправи', icon: Swords },
]

// ── App ──────────────────────────────────────────────────────────

type PuzzleTarget = 'request' | 'assignment' | 'board'

function TrainerNotices({ open }: { open: (target: PuzzleTarget) => void }) {
  const [request, setRequest] = useState(false)
  const [assignment, setAssignment] = useState(false)

  useEffect(() => {
    let version = 0
    const refresh = () => {
      if (document.hidden) return
      const id = ++version
      api<{ items: { status: string }[] }>('/student/trainers')
        .then(({ items }) => {
          if (id === version) setRequest(items.some((link) => link.status === 'pending'))
        })
        .catch(() => { /* Keep the last known state while offline. */ })
      api<{ items: { status: string }[] }>('/assignments')
        .then(({ items }) => {
          if (id === version) setAssignment(items.some((task) => task.status === 'active'))
        })
        .catch(() => { /* Keep the last known state while offline. */ })
    }
    refresh()
    window.addEventListener('focus', refresh)
    const timer = window.setInterval(refresh, 30000)
    return () => {
      version++
      window.removeEventListener('focus', refresh)
      window.clearInterval(timer)
    }
  }, [])

  if (!request && !assignment) return null
  return (
    <nav aria-label="Сповіщення тренера" className="trainer-notices">
      {request && <button className="btn btn-primary btn-sm" onClick={() => open('request')}>Запит від тренера</button>}
      {assignment && <button className="btn btn-secondary btn-sm" onClick={() => open('assignment')}>Завдання від тренера</button>}
    </nav>
  )
}

export function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [panel, setPanel] = useState<Panel>('import')
  const [theme, setTheme] = useState(0)
  const [games, setGames] = useState<GameSummary[]>([])
  const [gamesTotal, setGamesTotal] = useState(0)
  const [gamesOffset, setGamesOffset] = useState(0)
  const GAMES_LIMIT = 50
  const [beforeHalfMove, setBeforeHalfMove] = useState<number>()
  const [selectedGame, setSelectedGame] = useState<GameSummary | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [analyzeFen, setAnalyzeFen] = useState<string | undefined>(undefined)
  const [puzzleTheme, setPuzzleTheme] = useState<string | undefined>(undefined)
  const [puzzleForYou, setPuzzleForYou] = useState(false)

  // ── Init session ───────────────────────────────────────────────
  useEffect(() => {
    let live = true
    api<Session>('/session', {})
      .then((s) => {
        if (!live) return
        setSession(s)
        setReady(true)
      })
      .catch((e) => {
        if (live) setError((e as Error).message)
      })
    return () => {
      live = false
    }
  }, [])

  // ── Games loading ──────────────────────────────────────────────
  const loadGames = useCallback(() => {
    if (!ready) return
    api<{ items: GameSummary[]; total: number }>(`/games?limit=${GAMES_LIMIT}&offset=${gamesOffset}`)
      .then(({ items, total }) => {
        setGames(items)
        setGamesTotal(total)
        setSelectedGame((prev) => (prev ? items.find((g) => g.id === prev.id) ?? prev : prev))
      })
      .catch(() => { })
  }, [ready, gamesOffset])

  useEffect(() => {
    if (panel === 'games' || panel === 'puzzles') loadGames()
  }, [panel, loadGames])

  // QR-01: poll while any game is still being analyzed, then stop.
  const hasPendingAnalysis = games.some(
    (g) => g.status === 'queued' || g.status === 'analyzing' || g.status === 'importing',
  )

  useEffect(() => {
    if (!ready || !hasPendingAnalysis) return
    const timer = window.setInterval(loadGames, 1000)
    return () => window.clearInterval(timer)
  }, [ready, hasPendingAnalysis, loadGames])

  // ── Navigation ─────────────────────────────────────────────────
  const [puzzleTarget, setPuzzleTarget] = useState<PuzzleTarget>()
  const reviewRequest = useRef(0)
  const navigate = (next: Panel, target?: PuzzleTarget) => {
    reviewRequest.current++
    setBeforeHalfMove(undefined)
    setPuzzleTarget(target)
    setSelectedGame(null)
    setAnalyzeFen(undefined)
    setPuzzleTheme(undefined)
    setPuzzleForYou(false)
    setPanel(next)
  }

  const openReview = async (gameId: string, halfMove?: number) => {
    const request = ++reviewRequest.current
    try {
      const game = await api<GameSummary>(`/games/${encodeURIComponent(gameId)}`)
      if (request !== reviewRequest.current) return
      setError('')
      setBeforeHalfMove(halfMove)
      setSelectedGame(game)
      setPanel('games')
    } catch {
      if (request !== reviewRequest.current) return
      setError('Не вдалося відкрити партію. Перевірте з’єднання та спробуйте ще раз.')
    }
  }

  const role: UserRole = session?.role ?? 'player'
  const [switchingRole, setSwitchingRole] = useState(false)
  async function switchDemoRole(role: UserRole) {
    setSwitchingRole(true)
    try {
      await api<Session>('/demo/session', { role })
      window.location.reload()
    } catch (err) {
      setError((err as Error).message)
      setSwitchingRole(false)
    }
  }
  const meta = PANEL_META[panel]
  const signIn = `/auth/freebuff/signin?returnTo=${encodeURIComponent(location.pathname + location.search)}`

  return (
    <div className={`app theme-${theme}`}>
      {/* Sidebar */}
      <aside className="sidebar">
        <a
          className="brand"
          href="/"
          aria-label="Smart Chess Trainer — на головну"
          onClick={(e) => {
            e.preventDefault()
            navigate('import')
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
          {NAV_ITEMS.map(({ panel: p, label, icon: Icon }) => (
            <button
              key={p}
              className={panel === p ? 'nav-item selected' : 'nav-item'}
              onClick={() => navigate(p)}
            >
              <Icon size={19} />
              {label}
            </button>
          ))}
          {(role === 'trainer' || role === 'admin') && (
            <button
              className={panel === 'trainer' ? 'nav-item selected' : 'nav-item'}
              onClick={() => navigate('trainer')}
            >
              <Trophy size={19} />
              Прогрес учнів
            </button>
          )}
          {role === 'admin' && (
            <button
              className={panel === 'audit' ? 'nav-item selected' : 'nav-item'}
              onClick={() => navigate('audit')}
            >
              <ShieldAlert size={19} />
              Аудит безпеки
            </button>
          )}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="nav-item"
            aria-haspopup="dialog"
            onClick={() => setHelpOpen(true)}
          >
            <CircleHelp size={18} />
            Довідка
          </button>
          <div className="account">
            <div className="account-avatar">
              {(session?.name || 'Г').slice(0, 1)}
            </div>
            <div>
              <strong>{session?.signedIn ? session.name : 'Гість'}</strong>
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
            <h1>{meta.title}</h1>
          </div>
          <div className="header-actions">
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

        {ready && role === 'player' && panel !== 'puzzles' && (
          <TrainerNotices open={(target) => navigate('puzzles', target)} />
        )}

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button
              className="icon-button"
              aria-label="Закрити помилку"
              onClick={() => setError('')}
            >
              ×
            </button>
          </div>
        )}

        {session?.authEnabled === false && isDemoHost(location.hostname) && (
          <label className="demo-role">Демо-роль{' '}
            <select value={role} disabled={switchingRole}
              onChange={(event) => void switchDemoRole(event.target.value as UserRole)}>
              <option value="player">Учень</option>
              <option value="trainer">Тренер</option>
              <option value="admin">Адміністратор</option>
            </select>
          </label>
        )}
        <div className="panel-host">
          {panel === 'import' && (
            <ImportPanel
              onOpenGame={openReview}
              onImportSuccess={(game) => {
                loadGames()
                setSelectedGame(game)
                setPanel('games')
              }}
              onBatchSuccess={() => {
                loadGames()
                setPanel('games')
              }}
              onBookImported={() => navigate('puzzles', 'board')}
            />
          )}

          {panel === 'games' && !selectedGame && (
            <GamesListPanel
              games={games}
              total={gamesTotal}
              limit={GAMES_LIMIT}
              offset={gamesOffset}
              onPageChange={setGamesOffset}
              onSelectGame={(g) => setSelectedGame(g)}
              onTrain={(t) => {
                setAnalyzeFen(t.panel === 'analyze' ? t.fen : undefined)
                setPuzzleTheme(t.panel === 'puzzles' ? t.theme : undefined)
                setPuzzleForYou(t.panel === 'puzzles' && !!t.forYou)
                setPanel(t.panel)
              }}
              onDeleteGame={(id) => {
                fetch(`/api/games/${id}`, { method: 'DELETE' })
                  .then((r) => {
                    if (r.ok) loadGames()
                  })
                  .catch(() => { })
              }}
              onImportClick={() => navigate('import')}
            />
          )}

          {panel === 'games' && selectedGame && (
            <GameReviewPanel
              game={selectedGame}
              beforeHalfMove={beforeHalfMove}
              onBack={() => {
                setSelectedGame(null)
                setBeforeHalfMove(undefined)
                loadGames()
              }}
              onSolvePuzzles={() => navigate('puzzles', 'board')}
            />
          )}

          {panel === 'openings' && <OpeningTreePanel />}
          {panel === 'repertoire' && <RepertoirePanel />}
          {panel === 'analyze' && <FenAnalyzePanel initialFen={analyzeFen} />}
          {panel === 'puzzles' && (
            <PuzzlesPanel
              target={puzzleTarget}
              initialTheme={puzzleTheme}
              initialForYou={puzzleForYou}
              onOpenGame={openReview}
              gameNumber={(id) => {
                const index = games.findIndex((game) => game.id === id)
                return index < 0 ? null : gamesTotal - gamesOffset - index
              }}
            />
          )}
          {panel === 'trainer' && <TrainerPanel userRole={role} />}
          {panel === 'audit' && role === 'admin' && <AdminAuditPanel />}
        </div>
      </main>

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}
