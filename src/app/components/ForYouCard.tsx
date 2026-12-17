import { formatUkNumber, formatUkPercent } from '../lib/format-uk'
import { useEffect, useState } from 'react'
import { safeJson } from '../lib/safe-json'
import type { TrainTarget } from './MistakeStatsCard'
import { DIM_UA, type RankedItem } from '../../shared/recommender'

type ForYou = {
  errors: number
  profile: Array<{ dim: string; label: string; weight: number }>
  target_difficulty: number
  items: Array<RankedItem & { fen?: string }>
  metrics: {
    catalogue: number
    diversity: number
    coverage: number
    temporal: { hit_rate: number; baseline: number; train: number; test: number } | null
  }
}

const headline = (theme: string | null) => (theme && theme in DIM_UA ? DIM_UA[theme as keyof typeof DIM_UA] : 'Позиційна вправа')

/**
 * Content-based recommender output: the profile vector (themes + phases from the
 * player's own errors), a personal MMR-diversified mix of puzzles and endgame
 * studies, and the offline quality metrics of that list.
 */
export function ForYouCard({ refreshKey, onTrain }: { refreshKey: number; onTrain?: (t: TrainTarget) => void }) {
  const [data, setData] = useState<ForYou | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/recommendations?k=8', { cache: 'no-store' })
      .then((res) => safeJson<ForYou>(res, 'Не вдалося побудувати рекомендації.').then((d) => {
        if (!res.ok) throw new Error(d.error || 'Не вдалося побудувати рекомендації.')
        return d
      }))
      .then((d) => active && setData(d))
      .catch((e) => active && setError((e as Error).message))
    return () => {
      active = false
    }
  }, [refreshKey])

  if (error) return <section className="mstat-card" aria-label="Для вас"><p className="mstat-note" role="alert">{error}</p></section>
  if (!data || data.errors === 0) return null

  const t = data.metrics.temporal
  return (
    <section className="mstat-card foryou-card" aria-labelledby="foryou-title" data-testid="for-you">
      <h3 id="foryou-title">Для вас</h3>
      <div className="foryou-grid">
        <div>
          <h4 className="foryou-sub">Профіль слабких місць</h4>
          <ul className="foryou-profile" aria-label="Вектор профілю">
            {data.profile.slice(0, 7).map((p) => (
              <li key={p.dim}>
                <span className="foryou-dim">{p.label}</span>
                <span className="foryou-bar" aria-hidden="true"><span style={{ width: `${Math.round(p.weight * 100)}%` }} /></span>
                <span className="foryou-w">{formatUkNumber(p.weight, 2)}</span>
              </li>
            ))}
          </ul>
          <p className="otree-legend">
            Побудовано з {data.errors} ваших помилок: теми (пропущені важать більше за дозволені) і стадії, зважені за тяжкістю.
          </p>
        </div>

        <div>
          <h4 className="foryou-sub">Персональна добірка</h4>
          <ol className="foryou-items">
            {data.items.map((r) => (
              <li key={`${r.item.kind}-${r.item.id}`}>
                <div className="foryou-item-head">
                  <b>{r.item.kind === 'study' ? r.item.title : headline(r.item.theme)}</b>
                  <span className="foryou-score" title={`Збіг з профілем: ${r.reasons.join(', ') || '—'}`}>{formatUkNumber(r.score, 2)}</span>
                </div>
                <span className="otree-muted">
                  {r.item.kind === 'study' ? 'Позиція ендшпілю' : r.item.title} · {DIM_UA[r.item.phase].toLowerCase()}
                  {r.item.kind === 'puzzle' && ` · ${'★'.repeat(r.item.difficulty)}`}
                  {r.item.history === -1 && ' · раніше помилилися'}
                </span>
              </li>
            ))}
          </ol>
          {onTrain && (
            <div className="mstat-studies">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onTrain({ panel: 'puzzles', forYou: true })}>
                Розв’язувати добірку
              </button>
              {data.items.filter((r) => r.item.kind === 'study' && r.fen).slice(0, 2).map((r) => (
                <button key={r.item.id} type="button" className="btn-pill" onClick={() => onTrain({ panel: 'analyze', fen: r.fen! })}>
                  {r.item.title}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <p className="foryou-metrics" data-testid="rec-metrics">
        Якість добірки: різноманітність {formatUkNumber(data.metrics.diversity, 2)}, покриття тем {formatUkPercent(data.metrics.coverage * 100, 0)}
        {t
          ? <>, влучання топ-3 тем у пізніших партіях {formatUkPercent(t.hit_rate * 100, 0)} (випадково — {formatUkPercent(t.baseline * 100, 0)}; {t.train} / {t.test} помилок)</>
          : ', для перевірки на пізніших партіях замало даних'}
        .
      </p>
    </section>
  )
}
