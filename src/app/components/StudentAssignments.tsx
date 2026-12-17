import { formatUkNumber, pluralUk } from '../lib/format-uk'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { safeJson } from '../lib/safe-json'
import { THEME_PRIORITY, THEME_UA } from '../../shared/tactics'

export type Assignment = {
  id: string
  trainer_name: string
  theme: string | null
  target_count: number
  note: string | null
  due_at: number
  solved: number
  status: 'active' | 'done' | 'overdue'
}

type Profile = {
  errors: number
  profile: Array<{ dim: string; label: string; weight: number }>
  available: Record<string, number>
}

export const STATUS_UA: Record<Assignment['status'], string> = { active: 'триває', done: 'виконано', overdue: 'прострочено' }
export const themeName = (t: string | null) => (t ? (THEME_UA as Record<string, string>)[t] ?? t : 'Будь-яка тема')
const dateFmt = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short' })

export function AssignmentProgress({ a }: { a: Assignment }) {
  const pct = Math.min(100, Math.round((a.solved / a.target_count) * 100))
  return (
    <span className="assign-progress">
      <span className="foryou-bar" role="img" aria-label={`Розв’язано ${a.solved} з ${a.target_count}`}>
        <span style={{ width: `${pct}%` }} />
      </span>
      <span>{Math.min(a.solved, a.target_count)} / {a.target_count}</span>
      <span className={`assign-status assign-${a.status}`}>{STATUS_UA[a.status]}</span>
    </span>
  )
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init })
  const data = await safeJson<T>(res, "Помилка зв’язку. Спробуйте ще раз.")
  if (!res.ok) throw new Error(data.error || "Помилка зв’язку. Спробуйте ще раз.")
  return data
}

function useAssignments(url: string, version = 0) {
  const [items, setItems] = useState<Assignment[]>([])
  const [error, setError] = useState(false)
  const request = useRef(0)
  const reload = useCallback(async () => {
    const id = ++request.current
    try {
      const data = await call<{ items: Assignment[] }>(url)
      if (id !== request.current) return
      setItems(data.items)
      setError(false)
    } catch {
      if (id === request.current) setError(true)
    }
  }, [url])

  useEffect(() => {
    void reload()
    window.addEventListener('focus', reload)
    return () => {
      request.current++
      window.removeEventListener('focus', reload)
    }
  }, [reload, version])
  return { items, reload, error }
}

function RefreshAssignments({ error, reload }: { error: boolean; reload: () => void }) {
  return (
    <>
      {error && <p role="alert">Не вдалося оновити завдання. Дані можуть бути застарілими.</p>}
      <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>Оновити завдання</button>
    </>
  )
}

/** Trainer view of one student: weakness profile, assigning theme tasks, their progress. */
export function StudentAssignments({ studentId }: { studentId: string }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const { items, reload, error } = useAssignments(`/api/trainer/students/${studentId}/assignments`)
  const [theme, setTheme] = useState('')
  const [count, setCount] = useState(5)
  const [days, setDays] = useState(7)
  const [note, setNote] = useState('')
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    call<Profile>(`/api/trainer/students/${studentId}/profile`).then(setProfile).catch(() => setProfile(null))
  }, [studentId])

  // Preselect the student's weakest motif once the profile arrives.
  useEffect(() => {
    const top = profile?.profile.find((p) => (THEME_PRIORITY as string[]).includes(p.dim))
    if (top) setTheme(top.dim)
  }, [profile])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage(null)
    try {
      await call(`/api/trainer/students/${studentId}/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: theme || null, target_count: count, due_days: days, note }),
      })
      setMessage({ kind: 'ok', text: 'Завдання призначено.' })
      setNote('')
      reload()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  const remove = async (id: string) => {
    try {
      await call(`/api/trainer/assignments/${id}`, { method: 'DELETE' })
      reload()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    }
  }

  const available = (t: string) => profile?.available[t] ?? 0
  const anyAvailable = profile ? Object.values(profile.available).reduce((s, n) => s + n, 0) : 0

  return (
    <section className="assign-box" aria-labelledby="assign-title" data-testid="student-assignments">
      <h4 id="assign-title" className="foryou-sub">Слабкі місця учня</h4>
      {profile && profile.errors > 0 ? (
        <ul className="foryou-profile" aria-label="Вектор профілю учня">
          {profile.profile.slice(0, 5).map((p) => (
            <li key={p.dim}>
              <span className="foryou-dim">{p.label}</span>
              <span className="foryou-bar" aria-hidden="true"><span style={{ width: `${Math.round(p.weight * 100)}%` }} /></span>
              <span className="foryou-w">{formatUkNumber(p.weight, 2)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="otree-muted">Помилок у проаналізованих партіях учня ще немає.</p>
      )}

      <form className="assign-form" onSubmit={submit}>
        <h4 className="foryou-sub">Призначити завдання</h4>
        <label className="lichess-field">
          <span>Тема вправ</span>
          <select className="input" value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="">Будь-яка тема ({anyAvailable})</option>
            {THEME_PRIORITY.map((t) => (
              <option key={t} value={t}>{THEME_UA[t]} ({available(t)})</option>
            ))}
          </select>
        </label>
        <label className="lichess-field lichess-field-narrow">
          <span>Вправ</span>
          <input className="input" type="number" min={1} max={50} value={count} onChange={(e) => setCount(Number(e.target.value))} />
        </label>
        <label className="lichess-field lichess-field-narrow">
          <span>Днів</span>
          <input className="input" type="number" min={1} max={60} value={days} onChange={(e) => setDays(Number(e.target.value))} />
        </label>
        <label className="lichess-field assign-note">
          <span>Коментар учню</span>
          <input className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="необов’язково" />
        </label>
        <button type="submit" className="btn btn-primary">Призначити</button>
        {theme && available(theme) < count && (
          <p className="otree-muted assign-hint">
            Зараз в учня {pluralUk(available(theme), ['вправа', 'вправи', 'вправ'])} на цю тему — нові з’являться з наступних партій.
          </p>
        )}
        {message && <p className={message.kind === 'error' ? 'lichess-msg lichess-msg-error' : 'lichess-msg'} role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      </form>

      <RefreshAssignments error={error} reload={reload} />
      {items.length > 0 && (
        <table className="mstat-table assign-table">
          <caption>Завдання ({items.length})</caption>
          <thead>
            <tr>
              <th scope="col">Тема</th>
              <th scope="col">Прогрес</th>
              <th scope="col">До</th>
              <th scope="col"><span className="sr-only">Дії</span></th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id}>
                <th scope="row">{themeName(a.theme)}{a.note && <span className="otree-muted"> — {a.note}</span>}</th>
                <td><AssignmentProgress a={a} /></td>
                <td><span className="assign-due-label">До </span>{dateFmt.format(a.due_at)}</td>
                <td>
                  <button type="button" className="otree-add" aria-label={`Видалити завдання «${themeName(a.theme)}»`} onClick={() => remove(a.id)}>
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** Student view: assignments from trainers, each one opens the puzzles of its theme. */
export function MyAssignments({ onPick, version, focusAssignment }: { focusAssignment?: boolean; onPick: (theme: string | null) => void; version: number }) {
  const { items, reload, error } = useAssignments('/api/assignments', version)
  const firstActive = items.find((task) => task.status === 'active')
  if (!items.length && !error) return null
  return (
    <section className="mstat-card assign-mine" aria-labelledby="my-assign-title" data-testid="my-assignments">
      <h3 id="my-assign-title">Завдання від тренера</h3>
      <RefreshAssignments error={error} reload={reload} />
      <ul>
        {items.map((a) => (
          <li key={a.id}>
            <div>
              <b>{themeName(a.theme)}</b>
              <span className="otree-muted"> · від {a.trainer_name} · до {dateFmt.format(a.due_at)}</span>
              {a.note && <p className="otree-muted assign-note-text">{a.note}</p>}
            </div>
            <AssignmentProgress a={a} />
            {a.status !== 'done' && (
              <button type="button" className="btn btn-secondary btn-sm" autoFocus={focusAssignment && a.id === firstActive?.id} onClick={() => onPick(a.theme)}>
                Розв’язувати
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
