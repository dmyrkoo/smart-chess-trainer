import { formatUkNumber, formatUkPercent } from '../lib/format-uk'
import { useState, useEffect } from 'react'
import { Trophy, UserPlus, Users, AlertCircle, TrendingUp, TrendingDown, CheckCircle, LoaderCircle } from 'lucide-react'
import type { StudentProgress, UserRole } from '../../shared/sct-types.ts'
import { StudentAssignments } from './StudentAssignments'

export interface TrainerPanelProps {
  userRole: UserRole
}

export function TrainerPanel({ userRole }: TrainerPanelProps) {
  const [students, setStudents] = useState<
    { student_id: string; student_name: string; assigned_at: number; expires_at: number; status?: 'active' | 'pending' }[]
  >([])
  const [selectedStudentProgress, setSelectedStudentProgress] = useState<StudentProgress | null>(null)
  const [newStudentId, setNewStudentId] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  const isTrainerOrAdmin = userRole === 'trainer' || userRole === 'admin'

  const loadStudents = () => {
    if (!isTrainerOrAdmin) return
    fetch('/api/trainer/students')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setStudents(data)
      })
      .catch((err) => console.error('Failed to load students', err))
  }

  useEffect(() => {
    loadStudents()
    window.addEventListener('focus', loadStudents)
    return () => window.removeEventListener('focus', loadStudents)
  }, [isTrainerOrAdmin])

  const handleLinkStudent = async () => {
    if (!newStudentId.trim()) {
      setError("Введіть ID учня.")
      return
    }
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const res = await fetch('/api/trainer/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: newStudentId.trim() }),
      })
      const data = (await res.json()) as { error?: string; student_name: string; status?: string }
      if (!res.ok) throw new Error(data.error || "Не вдалося прив’язати учня.")
      setSuccess(data.status === 'pending'
        ? `Запит надіслано учню ${data.student_name}. Аналітика відкриється, коли учень підтвердить зв’язок у розділі «Вправи».`
        : `Учня ${data.student_name} додано до вашого кабінету.`)
      setNewStudentId('')
      loadStudents()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const [periodFrom, setPeriodFrom] = useState('')
  const [periodTo, setPeriodTo] = useState('')
  const [loadingProgress, setLoadingProgress] = useState(false)

  const loadProgress = async (studentId: string, from = periodFrom, to = periodTo) => {
    if (Boolean(from) !== Boolean(to)) {
      setError('Вкажіть обидві дати періоду: «Від» і «До».')
      return
    }
    if (from && to && from > to) {
      setError('Дата «Від» не може бути пізніше дати «До».')
      return
    }

    setLoadingProgress(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      const qs = params.toString() ? `?${params.toString()}` : ''
      const res = await fetch(`/api/trainer/students/${studentId}/progress${qs}`)
      const data = (await res.json()) as StudentProgress & { error?: string }
      if (res.ok) {
        setSelectedStudentProgress(data)
      } else {
        setError(data.error || 'Помилка доступу до прогресу учня.')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoadingProgress(false)
    }
  }

  const applyPreset = (days: number | null) => {
    if (days === null) {
      setPeriodFrom('')
      setPeriodTo('')
      if (selectedStudentProgress) loadProgress(selectedStudentProgress.student_id, '', '')
      return
    }
    const to = new Date()
    const from = new Date(to.getTime() - days * 86400000)
    const fromStr = from.toISOString().slice(0, 10)
    const toStr = to.toISOString().slice(0, 10)
    setPeriodFrom(fromStr)
    setPeriodTo(toStr)
    if (selectedStudentProgress) loadProgress(selectedStudentProgress.student_id, fromStr, toStr)
  }

  const handleUnlink = async (studentId: string, studentName: string) => {
    if (!window.confirm(`Завершити зв’язок з учнем ${studentName}? Доступ до аналітики буде закрито.`)) {
      return
    }
    try {
      const res = await fetch(`/api/trainer/students/${studentId}`, { method: 'DELETE' })
      if (res.ok) {
        setSuccess("Зв’язок з учнем завершено.")
        if (selectedStudentProgress?.student_id === studentId) {
          setSelectedStudentProgress(null)
        }
        loadStudents()
      } else {
        const data = (await res.json()) as { error?: string }
        setError(data.error || "Не вдалося завершити зв’язок.")
      }
    } catch (err) {
      setError((err as Error).message)
    }
  }

  if (!isTrainerOrAdmin) {
    return (
      <div className="panel trainer-panel">
        <div className="alert alert-warning">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <div>
            <strong>Кабінет тренера доступний для користувачів з роллю тренера або адміністратора.</strong>
            <p className="text-sm mt-1">Зверніться до адміністратора для зміни вашої ролі.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="panel trainer-panel">
      <div className="panel-header">
        <div>
          <h2>Кабінет тренера (контроль учнів та аналітика)</h2>
          <p className="panel-desc">
            Відстежуйте прогрес учнів, точність ходів, динаміку розв’язання вправ та помилки.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error mb-4">
          <AlertCircle className="w-4 h-4 mr-2" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="alert alert-success mb-4">
          <CheckCircle className="w-4 h-4 mr-2 text-emerald-400" />
          <span>{success}</span>
        </div>
      )}

      {/* Link new student form */}
      <div className="trainer-link-box">
        <h3>Прив’язати нового учня</h3>
        <div className="trainer-link-form">
          <input
            type="text"
            className="input"
            placeholder="Введіть ідентифікатор учня…"
            value={newStudentId}
            onChange={(e) => {
              setNewStudentId(e.target.value)
              setError('')
            }}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={handleLinkStudent}
          >
            <UserPlus className="w-4 h-4 mr-1" />
            Додати учня
          </button>
        </div>
      </div>

      {/* Period filter (FR-14) */}
      <div className="trainer-period-box mt-4">
        <h3>Період аналітики</h3>
        <div className="trainer-period-presets">
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => applyPreset(30)}>
            30 днів
          </button>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => applyPreset(90)}>
            90 днів
          </button>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => applyPreset(null)}>
            Увесь час
          </button>
        </div>
        <div className="trainer-period-form">
          <label>
            Від:
            <input
              type="date"
              className="input"
              value={periodFrom}
              max={periodTo || undefined}
              onChange={(e) => {
                setPeriodFrom(e.target.value)
                setError('')
              }}
            />
          </label>
          <label>
            До:
            <input
              type="date"
              className="input"
              value={periodTo}
              min={periodFrom || undefined}
              onChange={(e) => {
                setPeriodTo(e.target.value)
                setError('')
              }}
            />
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={Boolean(periodFrom) !== Boolean(periodTo) || loadingProgress}
            onClick={() => {
              if (selectedStudentProgress) loadProgress(selectedStudentProgress.student_id)
            }}
          >
            Застосувати
          </button>
          {(periodFrom || periodTo) && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => applyPreset(null)}
            >
              Скинути
            </button>
          )}
        </div>
        <p className="panel-desc">
          Період охоплює партії та спроби розв’язання. Динаміка порівнюється з попереднім періодом такої самої довжини.
        </p>
      </div>

      <div className="trainer-content-grid mt-6">
        {/* Students list */}
        <div className="students-list-col">
          <h3>Ваші учні ({students.length})</h3>
          {students.length === 0 ? (
            <p className="text-muted-foreground text-sm">У вас ще немає закріплених учнів.</p>
          ) : (
            <div className="students-list">
              {students.map((st) => (
                <div
                  key={st.student_id}
                  className={`student-item ${selectedStudentProgress?.student_id === st.student_id ? 'active' : ''}`}
                  onClick={() => { if (st.status !== 'pending') loadProgress(st.student_id) }}
                >
                  <Users className="w-4 h-4 mr-2 text-blue-400" />
                  <button type="button" className="student-info" disabled={st.status === 'pending'} onClick={(event) => { event.stopPropagation(); loadProgress(st.student_id) }}>
                    <strong>{st.student_name}</strong>
                    <span className="student-expiry">
                      {st.status === 'pending'
                        ? 'Очікує підтвердження учня'
                        : `Доступ до: ${new Date(st.expires_at).toLocaleDateString('uk-UA')}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    title={st.status === 'pending' ? 'Скасувати запит' : 'Завершити зв’язок'}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleUnlink(st.student_id, st.student_name)
                    }}
                  >
                    {st.status === 'pending' ? 'Скасувати' : 'Відв’язати'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Progress detail card */}
        <div className="student-progress-col">
          {loadingProgress ? (
            <div className="empty-state p-6" aria-busy="true">
              <LoaderCircle className="w-8 h-8 empty-icon animate-spin" />
              <p>Завантаження аналітики учня…</p>
            </div>
          ) : selectedStudentProgress ? (
            <div className="progress-card">
              <h3>Аналітика учня: {selectedStudentProgress.student_name}</h3>
              <p className="panel-desc">
                {periodFrom && periodTo ? `Період: ${periodFrom} — ${periodTo}` : 'Період: увесь час'}
              </p>
              <div className="progress-metrics-grid mt-4">
                <div className="progress-metric-box">
                  <span className="box-title">Зіграно партій</span>
                  <span className="box-val">{selectedStudentProgress.games_count}</span>
                </div>
                <div className="progress-metric-box">
                  <span className="box-title">Середня точність</span>
                  <span className="box-val text-emerald-400">{formatUkPercent(selectedStudentProgress.accuracy_pct)}</span>
                </div>
                <div className="progress-metric-box">
                  <span className="box-title">Розв’язано вправ</span>
                  <span className="box-val">
                    {selectedStudentProgress.puzzles_solved} / {selectedStudentProgress.puzzles_total}
                  </span>
                </div>
                <div className="progress-metric-box">
                  <span className="box-title">Спроб на вправу</span>
                  <span className="box-val">{formatUkNumber(selectedStudentProgress.avg_attempts)}</span>
                </div>
              </div>

              <div
                className={`progress-trend-box mt-4 ${selectedStudentProgress.improvement_trend < 0 ? 'trend-down' : ''}`}
              >
                {selectedStudentProgress.improvement_trend < 0 ? (
                  <TrendingDown className="w-5 h-5 text-amber-500 mr-2" />
                ) : (
                  <TrendingUp className="w-5 h-5 text-emerald-400 mr-2" />
                )}
                <span>
                  Динаміка: {selectedStudentProgress.improvement_trend > 0 ? '+' : ''}
                  {formatUkNumber(selectedStudentProgress.improvement_trend)} відс. пункт.{' '}
                  {selectedStudentProgress.improvement_trend > 0
                    ? '— точність зростає'
                    : selectedStudentProgress.improvement_trend < 0
                      ? '— точність знижується, варто попрацювати над зівками'
                      : '— без змін або немає даних за попередній період'}
                </span>
              </div>
              <StudentAssignments key={selectedStudentProgress.student_id} studentId={selectedStudentProgress.student_id} />
            </div>
          ) : (
            <div className="empty-state p-6">
              <Trophy className="w-8 h-8 empty-icon" />
              <p>Оберіть учня зі списку для перегляду аналітики та прогресу.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
