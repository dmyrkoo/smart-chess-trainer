import { useLanguage } from './language'
import { useCallback, useEffect, useState } from 'react'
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

const PANEL_META: Record<Panel, { title: string; subtitle: string }> = {
  import: { title: 'Імпорт партії', subtitle: 'PGN, FEN або PGN-книга з кількома партіями' },
  games: { title: 'Мої партії', subtitle: 'Аналіз і перегляд' },
  openings: { title: 'Дерево дебютів', subtitle: 'Мої партії · суперник з Lichess · chessdb.cn' },
  repertoire: { title: 'Репертуар', subtitle: 'Дебютні відповіді · повторення SM-2' },
  analyze: { title: 'Аналіз позиції', subtitle: 'Lichess Cloud, chessdb.cn і власний рушій' },
  puzzles: { title: 'Вправи', subtitle: 'Тактичний тренажер' },
  trainer: { title: 'Прогрес учнів', subtitle: 'Кабінет тренера' },
  audit: { title: 'Аудит безпеки', subtitle: 'Журнал відмов доступу' },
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

export function App() {
  const { t, language, setLanguage } = useLanguage()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [panel, setPanel] = useState<Panel>('import')
  const [theme, setTheme] = useState(0)
  const [games, setGames] = useState<GameSummary[]>([])
  const [gamesTotal, setGamesTotal] = useState(0)
  const [gamesOffset, setGamesOffset] = useState(0)
  const GAMES_LIMIT = 50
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
    if (panel === 'games') loadGames()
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
  const navigate = (next: Panel) => {
    setSelectedGame(null)
    setAnalyzeFen(undefined)
    setPuzzleTheme(undefined)
    setPuzzleForYou(false)
    setPanel(next)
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
          aria-label={t("Smart Chess Trainer — на головну")}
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
        <nav aria-label={t("Головна навігація")}>
          {NAV_ITEMS.map(({ panel: p, label, icon: Icon }) => (
            <button
              key={p}
              className={panel === p ? 'nav-item selected' : 'nav-item'}
              onClick={() => navigate(p)}
            >
              <Icon size={19} />
              {t(label)}
              {p === 'import' && <ArrowRight className="nav-arrow" size={16} />}
            </button>
          ))}
          {(role === 'trainer' || role === 'admin') && (
            <button
              className={panel === 'trainer' ? 'nav-item selected' : 'nav-item'}
              onClick={() => navigate('trainer')}
            >
              <Trophy size={19} />
              {t("Прогрес учнів")}
            </button>
          )}
          {role === 'admin' && (
            <button
              className={panel === 'audit' ? 'nav-item selected' : 'nav-item'}
              onClick={() => navigate('audit')}
            >
              <ShieldAlert size={19} />
              {t("Аудит безпеки")}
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
            {t("Довідка")}
          </button>
          <div className="account">
            <div className="account-avatar">
              {(session?.name || 'Г').slice(0, 1)}
            </div>
            <div>
              <strong>{session?.signedIn ? session.name : t("Гість")}</strong>
              {session?.signedIn ? (
                <form method="post" action="/auth/freebuff/signout">
                  <button>{t("Вийти")}</button>
                </form>
              ) : session?.authEnabled ? (
                <a href={signIn}>
                  {t("Увійти через Freebuff") + " "}<ArrowRight size={12} />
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
            <span className="eyebrow">{t(meta.subtitle)}</span>
            <h1>{t(meta.title)}</h1>
          </div>
          <div className="header-actions">
            <select className="btn btn-secondary btn-sm" aria-label="Language / Мова" value={language}
              onChange={(event) => setLanguage(event.target.value === "en" ? "en" : "uk")}>
              <option value="uk" lang="uk">Українська</option>
              <option value="en" lang="en">English</option>
            </select>
            <span className="quiet-badge">
              <i /> Smart Chess Trainer
            </span>
            <button
              className="icon-button"
              aria-label={t("Змінити кольори дошки")}
              title={t("Змінити кольори дошки")}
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
              aria-label={t("Закрити помилку")}
              onClick={() => setError('')}
            >
              ×
            </button>
          </div>
        )}

        {session?.authEnabled === false && isDemoHost(location.hostname) && (
          <label className="demo-role">{t("Демо-роль")}{' '}
            <select value={role} disabled={switchingRole}
              onChange={(event) => void switchDemoRole(event.target.value as UserRole)}>
              <option value="player">{t("Учень")}</option>
              <option value="trainer">{t("Тренер")}</option>
              <option value="admin">{t("Адміністратор")}</option>
            </select>
          </label>
        )}
        <div className="panel-host">
          {panel === 'import' && (
            <ImportPanel
              onImportSuccess={(game) => {
                loadGames()
                setSelectedGame(game)
                setPanel('games')
              }}
              onBatchSuccess={() => {
                loadGames()
                setPanel('games')
              }}
              onBookImported={() => {
                setPanel('puzzles')
              }}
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
              onBack={() => {
                setSelectedGame(null)
                loadGames()
              }}
              onSolvePuzzles={() => navigate('puzzles')}
            />
          )}

          {panel === 'openings' && <OpeningTreePanel />}
          {panel === 'repertoire' && <RepertoirePanel />}
          {panel === 'analyze' && <FenAnalyzePanel initialFen={analyzeFen} />}
          {panel === 'puzzles' && <PuzzlesPanel initialTheme={puzzleTheme} initialForYou={puzzleForYou} />}
          {panel === 'trainer' && <TrainerPanel userRole={role} />}
          {panel === 'audit' && role === 'admin' && <AdminAuditPanel />}
        </div>
      </main>

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}
