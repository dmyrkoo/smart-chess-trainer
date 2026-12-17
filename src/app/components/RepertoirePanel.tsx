import { pluralUk } from '../lib/format-uk'
import { useCallback, useEffect, useState } from 'react'
import { Chess, type Square } from 'chess.js'
import { Play, Trash2 } from 'lucide-react'
import { Board } from '../Board'
import { safeJson } from '../lib/safe-json'
import type { OwnerColor } from '../../shared/sct-types'

type Item = {
  id: string
  color: OwnerColor
  line: string
  san: string
  repetitions: number
  next_review_at: number
  last_correct: number | null
}
type Due = { id: string; color: OwnerColor; fen_norm: string; line: string }
type Review = { correct: boolean; expected: { san: string }; interval_days: number }

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init })
  const data = await safeJson<T>(res, "Помилка зв’язку. Спробуйте ще раз.")
  if (!res.ok) throw new Error(data.error || "Помилка зв’язку. Спробуйте ще раз.")
  return data
}

/** "1. e4 e5 2. Nf3" from a space-separated SAN line. */
function numbered(line: string): string {
  const sans = line ? line.split(' ') : []
  return sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${s}` : s)).join(' ')
}

function nextMoveLabel(line: string, san: string): string {
  const n = line ? line.split(' ').length : 0
  return n % 2 === 0 ? `${n / 2 + 1}. ${san}` : `${Math.floor(n / 2) + 1}… ${san}`
}

const dateFmt = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short' })

/** Opening repertoire drills with SM-2 spacing (chess.ceo-style). */
export function RepertoirePanel() {
  const [items, setItems] = useState<Item[]>([])
  const [dueCount, setDueCount] = useState(0)
  const [queue, setQueue] = useState<Due[] | null>(null)
  const [result, setResult] = useState<Review | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    call<{ items: Item[]; due: number }>('/api/repertoire')
      .then((d) => {
        setItems(d.items)
        setDueCount(d.due)
      })
      .catch((e) => setError((e as Error).message))
  }, [])
  useEffect(load, [load])

  const start = async () => {
    setError('')
    setResult(null)
    try {
      setQueue((await call<{ items: Due[] }>('/api/repertoire/due?limit=20')).items)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const current = queue?.[0] ?? null
  const fen = current ? `${current.fen_norm} 0 1` : new Chess().fen()

  const answer = async (from: Square, to: Square, promotion?: string) => {
    if (!current || result) return
    try {
      const uci = `${from}${to}${promotion ?? ''}`
      new Chess(fen).move({ from, to, promotion }) // ignore illegal drops
      setResult(await call<Review>(`/api/repertoire/${current.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uci }),
      }))
    } catch {
      // Illegal move: keep waiting for an answer.
    }
  }

  const next = () => {
    setResult(null)
    setQueue((q) => (q ? q.slice(1) : q))
    load()
  }

  const remove = async (id: string) => {
    try {
      await call(`/api/repertoire/${id}`, { method: 'DELETE' })
      load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const now = Date.now()
  const byColor = (c: OwnerColor) => items.filter((i) => i.color === c)

  return (
    <div className="panel rep-panel">
      <div className="panel-header">
        <div>
          <h2>Мій репертуар</h2>
          <p className="panel-desc">
            Ходи, які ви обрали в «Дебютах». Тренажер показує позицію — ви відповідаєте ходом на дошці, а інтервал
            наступного повторення рахується за SM-2.
          </p>
        </div>
      </div>

      {error && <p className="mstat-note" role="alert">{error}</p>}

      {queue === null || (!current && queue.length === 0) ? (
        <div className="rep-start">
          <p className="rep-due" data-testid="rep-due">
            {queue !== null && <>Сесію завершено. </>}
            До повторення: <b>{dueCount}</b> з {items.length}
          </p>
          <button type="button" className="btn btn-primary" disabled={dueCount === 0} onClick={start}>
            <Play className="w-4 h-4 mr-2" /> Тренувати
          </button>
        </div>
      ) : current && (
        <div className="otree-layout rep-drill">
          <div className="otree-board">
            <Board fen={fen} pgn="" orientation={current.color} turn={current.color} enabled={!result} showBestMove={false} onMove={answer} />
          </div>
          <div className="otree-side">
            <p className="rep-line">{numbered(current.line) || 'Початкова позиція'}</p>
            <p className="rep-prompt">
              Ваш хід {current.color === 'w' ? 'білими' : 'чорними'} за репертуаром? Залишилось: {queue!.length}
            </p>
            {result && (
              <div className={result.correct ? 'rep-result rep-ok' : 'rep-result rep-bad'} role="status">
                {result.correct
                  ? `Правильно! Наступне повторення через ${pluralUk(Math.max(1, result.interval_days), ['день', 'дні', 'днів'])}.`
                  : `Ні — у репертуарі ${result.expected.san}. Повторимо завтра.`}
                <button type="button" className="btn btn-secondary btn-sm" onClick={next}>Далі</button>
              </div>
            )}
          </div>
        </div>
      )}

      {(['w', 'b'] as const).map((c) => (
        <table key={c} className="mstat-table rep-table" data-testid={`rep-list-${c}`}>
          <caption>{c === 'w' ? 'Білими' : 'Чорними'} ({byColor(c).length})</caption>
          <thead>
            <tr>
              <th scope="col">Позиція і хід</th>
              <th scope="col">Повторення</th>
              <th scope="col"><span className="sr-only">Дії</span></th>
            </tr>
          </thead>
          <tbody>
            {byColor(c).map((i) => (
              <tr key={i.id}>
                <th scope="row">
                  <span className="otree-muted">{numbered(i.line)}</span> <b>{nextMoveLabel(i.line, i.san)}</b>
                </th>
                <td>
                  {i.next_review_at <= now ? 'сьогодні' : dateFmt.format(i.next_review_at)}
                  {i.last_correct === 0 && <span className="otree-bad"> · помилка</span>}
                </td>
                <td>
                  <button type="button" className="otree-add" aria-label={`Видалити ${i.san} з репертуару`} onClick={() => remove(i.id)}>
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
            {byColor(c).length === 0 && (
              <tr><td colSpan={3} className="otree-muted">Поки порожньо — додайте ходи у «Дебютах».</td></tr>
            )}
          </tbody>
        </table>
      ))}
    </div>
  )
}
