import { useLanguage } from '../language'
import { useState } from 'react'
import { Download } from 'lucide-react'
import { safeJson } from '../lib/safe-json'

type Result = { imported_count: number; duplicates_count: number; skipped_count: number }

type Source = 'lichess' | 'chesscom'
const LABEL: Record<Source, string> = { lichess: 'Lichess', chesscom: 'Chess.com' }

/** Imports the player's own public Lichess or chess.com games; colour comes from the PGN tags. */
export function LichessImportCard({ onImported }: { onImported: () => void }) {
  const { t } = useLanguage()
  const [source, setSource] = useState<Source>('lichess')
  const [username, setUsername] = useState('')
  const [max, setMax] = useState(20)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch(`/api/${source}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), max }),
      })
      const data = await safeJson<Result>(res, t("Помилка зв’язку. Спробуйте ще раз."))
      if (!res.ok) throw new Error(data.error || t("Помилка зв’язку. Спробуйте ще раз."))
      const parts = [`імпортовано ${data.imported_count}`]
      if (data.duplicates_count) parts.push(`вже були ${data.duplicates_count}`)
      if (data.skipped_count) parts.push(`пропущено ${data.skipped_count} (інші варіанти шахів)`)
      setMessage({ kind: 'ok', text: `${LABEL[source]}: ${parts.join(', ')}.` })
      if (data.imported_count) onImported()
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="lichess-import" onSubmit={submit} aria-labelledby="lichess-import-title">
      <h3 id="lichess-import-title">{t("Синхронізація акаунта")}</h3>
      <p className="panel-desc">
        {t("Останні публічні партії з Lichess або Chess.com. Колір визначається автоматично, аналіз запускається для кожної нової партії.")}
      </p>
      <div className="otree-seg lichess-source" role="group" aria-label={t("Сайт")}>
        {(['lichess', 'chesscom'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={source === s} onClick={() => { setSource(s); setMessage(null) }}>
            {LABEL[s]}
          </button>
        ))}
      </div>
      <div className="lichess-import-row">
        <label className="lichess-field">
          <span>{t("Нікнейм на") + " "}{LABEL[source]}</span>
          <input
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={t("ваш нікнейм")}
            autoComplete="off"
            spellCheck={false}
            required
            pattern="[A-Za-z0-9][A-Za-z0-9_\-]{1,29}"
          />
        </label>
        <label className="lichess-field lichess-field-narrow">
          <span>{t("Партій")}</span>
          <select className="input" value={max} onChange={(e) => setMax(Number(e.target.value))}>
            {[10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || !username.trim()}>
          <Download className="w-4 h-4 mr-2" />
          {busy ? t("Завантаження…") : `Імпортувати з ${LABEL[source]}`}
        </button>
      </div>
      {message && (
        <p className={message.kind === 'error' ? 'lichess-msg lichess-msg-error' : 'lichess-msg'} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
    </form>
  )
}
