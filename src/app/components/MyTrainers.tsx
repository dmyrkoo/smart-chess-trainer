import { useCallback, useEffect, useRef, useState } from 'react'
import { safeJson } from '../lib/safe-json'

type TrainerLink = {
  trainer_id: string
  trainer_name: string
  assigned_at: number
  expires_at: number
  status: 'active' | 'pending'
}

const dateFmt = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' })
const NET_ERROR = 'Помилка зв’язку. Спробуйте ще раз.'

/** Student view (A1-01): own id for the trainer, incoming requests and active trainers. */
export function MyTrainers({ onChange, focusRequest }: { onChange?: () => void; focusRequest?: boolean }) {
  const [studentId, setStudentId] = useState('')
  const [items, setItems] = useState<TrainerLink[]>([])
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const [loadFailed, setLoadFailed] = useState(false)
  const request = useRef(0)
  const load = useCallback(() => {
    const id = ++request.current
    fetch('/api/student/trainers', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(NET_ERROR)
        const data = await safeJson<{ student_id: string; items: TrainerLink[] }>(res, NET_ERROR)
        if (request.current !== id) return
        setStudentId(data.student_id)
        setItems(data.items)
        setLoadFailed(false)
      })
      .catch(() => {
        if (request.current === id) setLoadFailed(true)
      })
  }, [])

  useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  const act = async (link: TrainerLink, action: 'accept' | 'decline') => {
    if (action === 'decline' && link.status === 'active'
      && !window.confirm(`Завершити зв’язок з тренером ${link.trainer_name}? Тренер більше не бачитиме вашу статистику.`)) {
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch(`/api/student/trainers/${encodeURIComponent(link.trainer_id)}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const data = await safeJson<{ error?: string }>(res, NET_ERROR)
      if (!res.ok) throw new Error(data.error || NET_ERROR)
      setMessage({
        kind: 'ok',
        text: action === 'accept'
          ? `${link.trainer_name} тепер бачить вашу статистику й може давати завдання.`
          : link.status === 'active'
            ? `Зв’язок з тренером ${link.trainer_name} завершено.`
            : `Запит від ${link.trainer_name} відхилено.`,
      })
      load()
      onChange?.()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(studentId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  if (!studentId && !loadFailed) return null
  const pending = items.filter((x) => x.status === 'pending')
  const active = items.filter((x) => x.status === 'active')

  return (
    <section className="mstat-card assign-mine my-trainers" aria-labelledby="my-trainers-title" data-testid="my-trainers">
      <h3 id="my-trainers-title">Мій тренер</h3>
      {loadFailed && (
        <div role="alert">
          Не вдалося оновити список тренерів.{' '}
          <button type="button" className="btn btn-secondary btn-sm" onClick={load}>Спробувати ще раз</button>
        </div>
      )}
      {studentId && <p className="otree-muted my-trainers-id">
        Ваш ідентифікатор для тренера: <code>{studentId}</code>{' '}
        <button type="button" className="btn btn-secondary btn-sm" onClick={copyId}>
          {copied ? 'Скопійовано' : 'Копіювати'}
        </button>
      </p>}

      {message && (
        <p className={message.kind === 'ok' ? 'alert alert-success' : 'alert alert-error'} role="status">{message.text}</p>
      )}

      {pending.length > 0 && (
        <ul className="pending-trainers" aria-label="Запити від тренерів">
          {pending.map((link, index) => (
            <li key={link.trainer_id}>
              <div>
                <b>{link.trainer_name}</b>
                <span className="otree-muted"> хоче бачити вашу статистику й давати завдання до {dateFmt.format(link.expires_at)}</span>
              </div>
              <span className="my-trainers-actions">
                <button type="button" className="btn btn-primary btn-sm" autoFocus={focusRequest && index === 0} disabled={busy} onClick={() => act(link, 'accept')}>
                  Прийняти
                </button>
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(link, 'decline')}>
                  Відхилити
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {active.length > 0 && (
        <ul aria-label="Активні тренери">
          {active.map((link) => (
            <li key={link.trainer_id}>
              <div>
                <b>{link.trainer_name}</b>
                <span className="otree-muted"> · доступ до {dateFmt.format(link.expires_at)}</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(link, 'decline')}>
                Завершити зв’язок
              </button>
            </li>
          ))}
        </ul>
      )}

      {!loadFailed && items.length === 0 && (
        <p className="otree-muted">Тренерів поки немає. Передайте ідентифікатор тренерові — його запит з’явиться тут.</p>
      )}
    </section>
  )
}
