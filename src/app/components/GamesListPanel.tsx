import { Swords, Eye, LoaderCircle, AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import type { GameSummary } from '../../shared/sct-types.ts'
import { MistakeStatsCard, type TrainTarget } from './MistakeStatsCard'
import { ForYouCard } from './ForYouCard'

export interface GamesListPanelProps {
  games: GameSummary[]
  total?: number
  limit?: number
  offset?: number
  onPageChange?: (nextOffset: number) => void
  onSelectGame: (game: GameSummary) => void
  onDeleteGame?: (id: string) => void
  onImportClick: () => void
  onTrain?: (target: TrainTarget) => void
}

export function GamesListPanel({
  games,
  total,
  limit = 50,
  offset = 0,
  onPageChange,
  onSelectGame,
  onDeleteGame,
  onImportClick,
  onTrain,
}: GamesListPanelProps) {
  const totalCount = total ?? games.length
  const totalPages = Math.max(1, Math.ceil(totalCount / limit))
  const currentPage = Math.floor(offset / limit) + 1
  if (games.length === 0) {
    return (
      <div className="panel empty-state">
        <Swords className="w-12 h-12 empty-icon" />
        <h3>Немає імпортованих партій</h3>
        <p>Імпортуйте одну або кілька партій у форматі PGN, щоб почати аналіз.</p>
        <button type="button" className="btn btn-primary mt-4" onClick={onImportClick}>
          Імпортувати PGN
        </button>
      </div>
    )
  }

  return (
    <div className="panel games-list-panel">
      <div className="panel-header">
        <div>
          <h2>Ваші партії ({totalCount})</h2>
          <p className="panel-desc">Оберіть партію для детального аналізу, перегляду помилок та тренування тактики.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onImportClick}>
          + Додати партію
        </button>
      </div>

      <MistakeStatsCard refreshKey={games.filter((g) => g.status === 'complete').length} onTrain={onTrain} />
      <ForYouCard refreshKey={games.filter((g) => g.status === 'complete').length} onTrain={onTrain} />

      <div className="games-grid">
        {games.map((g, idx) => {
          const dateStr = new Date(g.created_at).toLocaleDateString('uk-UA', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })
          const isWhite = g.owner_color === 'w'

          return (
            <div
              key={g.id}
              className="game-card"
              onClick={() => onSelectGame(g)}
            >
              <div className="game-card-header">
                <span className="game-card-title">
                  Партія #{totalCount - offset - idx}
                </span>
                <span className={`color-badge ${isWhite ? 'white' : 'black'}`}>
                  {isWhite ? '⚪ Білі' : '⚫ Чорні'}
                </span>
              </div>

              {g.status !== 'complete' && (
                <div className={`game-status game-status-${g.status}`} role="status">
                  {g.status === 'failed' ? (
                    <>
                      <AlertTriangle className="w-4 h-4" /> Помилка аналізу
                    </>
                  ) : g.status === 'queued' || g.status === 'importing' ? (
                    <>
                      <Clock className="w-4 h-4" /> У черзі
                    </>
                  ) : g.status === 'analyzing' ? (
                    <>
                      <LoaderCircle className="w-4 h-4 animate-spin" /> Аналізуємо…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Готово
                    </>
                  )}
                </div>
              )}

              <div className="game-card-body">
                <div className="game-metric">
                  <span className="metric-label">Ходів:</span>
                  <span className="metric-value">{Math.ceil(g.move_count / 2)}</span>
                </div>
                <div className="game-metric">
                  <span className="metric-label">Зівків:</span>
                  <span className={`metric-value ${g.blunders > 0 ? 'text-red-400 font-bold' : ''}`}>
                    {g.blunders}
                  </span>
                </div>
                <div className="game-metric">
                  <span className="metric-label">Помилок:</span>
                  <span className={`metric-value ${g.mistakes > 0 ? 'text-orange-400' : ''}`}>
                    {g.mistakes}
                  </span>
                </div>
                <div className="game-metric">
                  <span className="metric-label">Вправ:</span>
                  <span className="metric-value font-semibold text-emerald-400">
                    {g.puzzle_count}
                  </span>
                </div>
              </div>

              <div className="game-card-footer">
                <span className="game-date">{dateStr}</span>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                  {onDeleteGame && (
                    <button
                      type="button"
                      className="btn-link"
                      aria-label={`Видалити партію ${totalCount - offset - idx}`}
                      style={{ color: '#b91c1c' }}
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteGame(g.id)
                      }}
                    >
                      Видалити
                    </button>
                  )}
                  <button type="button" className="btn-link">
                    <Eye className="w-4 h-4 mr-1" /> Аналіз
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {onPageChange && totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '1.5rem',
            paddingTop: '1rem',
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={offset === 0}
            onClick={() => onPageChange(Math.max(0, offset - limit))}
          >
            ← Попередня
          </button>
          <span className="text-sm text-muted-foreground">
            Сторінка {currentPage} з {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={offset + limit >= totalCount}
            onClick={() => onPageChange(offset + limit)}
          >
            Наступна →
          </button>
        </div>
      )}
    </div>
  )
}
