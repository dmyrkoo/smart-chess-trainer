import { formatUkPercent, pluralFormUk } from '../lib/format-uk'
import { useEffect, useState } from 'react'
import type { ErrorCounts, GamePhase, MistakeStats } from '../../shared/mistake-stats'
import { safeJson } from '../lib/safe-json'
import { buildRecommendations, ENDGAME_STUDIES, type Recommendation } from '../../shared/recommendations'
import { THEME_UA } from '../../shared/tactics'

export type TrainTarget = { panel: 'openings' } | { panel: 'puzzles'; theme?: string; forYou?: boolean } | { panel: 'analyze'; fen: string }

function Recommendations({ items, onTrain }: { items: Recommendation[]; onTrain?: (t: TrainTarget) => void }) {
  if (!items.length) return null
  return (
    <section className="mstat-recs" aria-labelledby="mstat-recs-title" data-testid="recommendations">
      <h4 id="mstat-recs-title">Що тренувати далі</h4>
      <ol className="mstat-rec-list">
        {items.map((r) => (
          <li key={r.kind} className={`mstat-rec mstat-rec-${r.kind}`}>
            <b>{r.title}</b>
            <p>{r.text}</p>
            {onTrain && r.kind === 'theme' && r.theme && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onTrain({ panel: 'puzzles', theme: r.theme })}>
                Вправи на тему «{THEME_UA[r.theme]}»
              </button>
            )}
            {onTrain && r.kind === 'time' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onTrain({ panel: 'openings' })}>
                Підготувати дебюти в репертуарі
              </button>
            )}
            {onTrain && r.kind === 'endgame' && (
              <div className="mstat-studies" role="group" aria-label="Позиції ендшпілю">
                {ENDGAME_STUDIES.map((st) => (
                  <button key={st.id} type="button" className="btn-pill" title={st.goal} onClick={() => onTrain({ panel: 'analyze', fen: st.fen })}>
                    {st.title}
                  </button>
                ))}
              </div>
            )}
            {onTrain && r.kind === 'opening' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onTrain({ panel: 'openings' })}>
                До дерева дебютів
              </button>
            )}
            {onTrain && r.kind === 'tactics' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onTrain({ panel: 'puzzles' })}>
                До вправ
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

const PHASE_UA: Record<GamePhase, string> = {
  opening: 'Дебют',
  middlegame: 'Мітельшпіль',
  endgame: 'Ендшпіль',
}

const total = (c: ErrorCounts) => c.blunder + c.mistake + c.inaccuracy

function Bar({ counts, max }: { counts: ErrorCounts; max: number }) {
  if (max === 0) return null
  return (
    <span className="mstat-bar" aria-hidden="true">
      <span className="mstat-seg mstat-blunder" style={{ width: `${(counts.blunder / max) * 100}%` }} />
      <span className="mstat-seg mstat-mistake" style={{ width: `${(counts.mistake / max) * 100}%` }} />
      <span className="mstat-seg mstat-inaccuracy" style={{ width: `${(counts.inaccuracy / max) * 100}%` }} />
    </span>
  )
}

/** Player dashboard: own errors by type, game phase and ECO opening (spec §6.13). */
export function MistakeStatsCard({ refreshKey, onTrain }: { refreshKey: number; onTrain?: (t: TrainTarget) => void }) {
  const [stats, setStats] = useState<MistakeStats | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/stats/mistakes')
      .then((res) => safeJson<MistakeStats>(res, 'Не вдалося завантажити статистику помилок.').then((data) => {
        if (!res.ok) throw new Error(data.error || 'Не вдалося завантажити статистику помилок.')
        return data
      }))
      .then((data) => {
        if (active) {
          setStats(data)
          setError('')
        }
      })
      .catch((err) => {
        if (active) setError((err as Error).message)
      })
    return () => {
      active = false
    }
  }, [refreshKey])

  if (error) {
    return (
      <section className="mstat-card" aria-label="Мої помилки">
        <p className="mstat-note" role="alert">{error}</p>
      </section>
    )
  }
  if (!stats) {
    return (
      <section className="mstat-card" aria-label="Мої помилки" aria-busy="true">
        <p className="mstat-note">Статистика помилок завантажується…</p>
      </section>
    )
  }

  const all = total(stats.totals)
  const phaseMax = Math.max(0, ...Object.values(stats.by_phase).map(total))
  const openingMax = Math.max(0, ...stats.by_opening.map(total))

  return (
    <section className="mstat-card" aria-labelledby="mstat-title" data-testid="mistake-stats">
      <h3 id="mstat-title">Мої помилки</h3>
      {all === 0 ? (
        <p className="mstat-note">Помилок у проаналізованих партіях не знайдено — або аналіз ще триває.</p>
      ) : (
        <>
          <div className="mstat-tiles">
            <div className="mstat-tile mstat-tile-blunder">
              <span className="mstat-num">{stats.totals.blunder}</span>
              <span>{pluralFormUk(stats.totals.blunder, ['зівок', 'зівки', 'зівків'])} (??)</span>
            </div>
            <div className="mstat-tile mstat-tile-mistake">
              <span className="mstat-num">{stats.totals.mistake}</span>
              <span>{pluralFormUk(stats.totals.mistake, ['помилка', 'помилки', 'помилок'])} (?)</span>
            </div>
            <div className="mstat-tile mstat-tile-inaccuracy">
              <span className="mstat-num">{stats.totals.inaccuracy}</span>
              <span>{pluralFormUk(stats.totals.inaccuracy, ['неточність', 'неточності', 'неточностей'])} (?!)</span>
            </div>
          </div>
          {stats.clocked_errors > 0 && (
            <p className="mstat-clock" data-testid="time-trouble">
              <b>У цейтноті:</b> {total(stats.time_trouble)} з {stats.clocked_errors} помилок
              ({formatUkPercent((total(stats.time_trouble) / stats.clocked_errors) * 100, 0)}), з них зівків — {stats.time_trouble.blunder}.
              <span className="otree-muted"> Цейтнот — менше 15 % базового часу (від 10 до 30 с).</span>
            </p>
          )}

          <div className="mstat-tables">
            <table className="mstat-table">
              <caption>За стадією партії</caption>
              <thead>
                <tr>
                  <th scope="col">Стадія</th>
                  <th scope="col">??</th>
                  <th scope="col">?</th>
                  <th scope="col">?!</th>
                  <th scope="col"><span className="sr-only">Розподіл</span></th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(PHASE_UA) as GamePhase[]).map((p) => (
                  <tr key={p}>
                    <th scope="row">{PHASE_UA[p]}</th>
                    <td>{stats.by_phase[p].blunder}</td>
                    <td>{stats.by_phase[p].mistake}</td>
                    <td>{stats.by_phase[p].inaccuracy}</td>
                    <td className="mstat-bar-cell"><Bar counts={stats.by_phase[p]} max={phaseMax} /></td>
                  </tr>
                ))}
              </tbody>
            </table>

            {stats.by_theme.length > 0 && (
              <table className="mstat-table" data-testid="theme-stats">
                <caption>За тактичними темами</caption>
                <thead>
                  <tr>
                    <th scope="col">Тема</th>
                    <th scope="col">Пропущено</th>
                    <th scope="col">Дозволено</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.by_theme.map((t) => (
                    <tr key={t.theme}>
                      <th scope="row">{THEME_UA[t.theme]}</th>
                      <td>{t.missed}</td>
                      <td>{t.allowed}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className="otree-muted">{THEME_UA.quiet}</th>
                    <td colSpan={2} className="otree-muted">{stats.quiet_errors}</td>
                  </tr>
                </tbody>
              </table>
            )}

            <table className="mstat-table">
              <caption>За дебютами (ECO)</caption>
              <thead>
                <tr>
                  <th scope="col">Дебют</th>
                  <th scope="col">Партій</th>
                  <th scope="col">??</th>
                  <th scope="col">?</th>
                  <th scope="col">?!</th>
                </tr>
              </thead>
              <tbody>
                {stats.by_opening.map((o) => (
                  <tr key={`${o.eco}|${o.name}`}>
                    <th scope="row">
                      <span className="mstat-eco">{o.eco}</span> {o.name}
                      <Bar counts={o} max={openingMax} />
                    </th>
                    <td>{o.games}</td>
                    <td>{o.blunder}</td>
                    <td>{o.mistake}</td>
                    <td>{o.inaccuracy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Recommendations items={buildRecommendations(stats)} onTrain={onTrain} />
        </>
      )}
    </section>
  )
}
