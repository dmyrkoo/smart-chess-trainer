import { useCallback, useEffect, useState } from 'react'
import { ShieldAlert, Download, RefreshCw, AlertCircle } from 'lucide-react'

interface AuditLogRow {
  id: string
  user_id: string | null
  user_name: string
  resource: string
  reason: string
  attempted_at: number
}

interface AdminMetrics {
  users: number
  games: number
  puzzles: number
  positions: number
  denials: number
}

export function AdminAuditPanel() {
  const [rows, setRows] = useState<AuditLogRow[]>([])
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadLog = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [res, mRes] = await Promise.all([
        fetch('/api/admin/audit-log?limit=100', { cache: 'no-store' }),
        fetch('/api/admin/metrics', { cache: 'no-store' }),
      ])
      const data = (await res.json()) as { items?: AuditLogRow[]; error?: string }
      if (!res.ok) {
        throw new Error(data.error || 'Не вдалося завантажити журнал аудиту.')
      }
      setRows(data.items || [])
      if (mRes.ok) {
        setMetrics((await mRes.json()) as AdminMetrics)
      }
    } catch (err) {
      setError((err as Error).message || 'Помилка завантаження журналу аудиту.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadLog()
  }, [loadLog])

  const handleDownloadCsv = () => {
    window.location.href = '/api/admin/audit-log?limit=100&format=csv'
  }

  return (
    <div className="panel admin-audit-panel" style={{ minWidth: 0, maxWidth: '100%' }}>
      <div className="panel-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2>Журнал безпеки (останні 100 відмов)</h2>
          <p className="panel-desc">
            Перегляд спроб несанкціонованого доступу до ресурсів. Доступно лише адміністратору.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => void loadLog()} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} />
            Оновити
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownloadCsv}>
            <Download className="w-4 h-4 mr-1" />
            Експорт CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error mt-4" role="alert">
          <AlertCircle className="w-4 h-4 mr-2" />
          <span>{error}</span>
        </div>
      )}

      {metrics && (
        <div
          aria-label="Системні метрики"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: '0.75rem',
            marginTop: '1rem',
          }}
        >
          {[
            ['Користувачі', metrics.users],
            ['Партії', metrics.games],
            ['Вправи', metrics.puzzles],
            ['Позиції в кеші', metrics.positions],
            ['Відмови', metrics.denials],
          ].map(([label, val]) => (
            <div
              key={label}
              style={{
                padding: '0.65rem 0.85rem',
                borderRadius: '0.5rem',
                border: '1px solid var(--line)',
                background: 'var(--paper)',
              }}
            >
              <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{label}</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--ink)' }}>{val}</div>
            </div>
          ))}
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="p-8 text-center text-muted-foreground">Завантаження журналу…</div>
      ) : rows.length === 0 && !error ? (
        <div className="empty-state p-8">
          <ShieldAlert className="w-12 h-12 empty-icon" />
          <h3>Відмов доступу не зафіксовано</h3>
          <p>У журналі безпеки поки що немає записів.</p>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Таблиця журналу безпеки"
          style={{ overflowX: 'auto', maxWidth: '100%', marginTop: '1rem' }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', textAlign: 'left' }}>
            <thead>
              <tr className="border-b border-white/10 text-muted-foreground">
                <th className="py-2 px-3">Час</th>
                <th className="py-2 px-3">Користувач</th>
                <th className="py-2 px-3">Ресурс</th>
                <th className="py-2 px-3">Причина</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-white/5 hover:bg-white/5">
                  <td className="py-2 px-3 whitespace-nowrap">
                    {new Date(r.attempted_at).toLocaleString('uk-UA')}
                  </td>
                  <td className="py-2 px-3">
                    <span>{r.user_name}</span>
                    {r.user_id && <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{r.user_id}</div>}
                  </td>
                  <td className="py-2 px-3 font-mono text-xs">{r.resource}</td>
                  <td style={{ padding: '0.5rem 0.75rem', fontFamily: 'monospace', fontSize: '0.75rem', color: '#b91c1c' }}>{r.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
