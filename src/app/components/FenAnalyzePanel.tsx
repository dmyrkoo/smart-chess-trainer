import { pluralUk } from '../lib/format-uk'
import { useEffect, useState } from 'react'
import { Chess } from 'chess.js'
import { Search, LoaderCircle, AlertCircle, Sparkles, ArrowUpDown, Copy, Check, ExternalLink } from 'lucide-react'
import { Board } from '../Board'
import { EvalBar } from './EvalBar'
import { safeJson } from '../lib/safe-json'
import { analyseLocally, useLocalEngineSetting, LOCAL_ENGINE_FALLBACK_MESSAGE } from '../lib/stockfish-engine'
import { LocalEngineToggle } from './LocalEngineToggle'
import type { TablebaseInfo } from '../../shared/eval-adapter'

const TB_RESULT: Record<TablebaseInfo['category'], string> = { win: 'виграш', draw: 'нічия', loss: 'поразка' }

/** "Виграш білих" from the side-to-move category. */
function tablebaseVerdict(tb: TablebaseInfo, fen: string): string {
  if (tb.category === 'draw') return 'Нічия'
  const stm = fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const winner = (tb.category === 'win') === (stm === 'w') ? 'білих' : 'чорних'
  return `Виграш ${winner}`
}

/** Cached tablebase rows keep only the score: its sign is the exact result. */
function scoreVerdict(cp: number): string {
  return cp === 0 ? 'Нічия' : cp > 0 ? 'Виграш білих' : 'Виграш чорних'
}

export function FenAnalyzePanel({ initialFen }: { initialFen?: string } = {}) {
  const [fenInput, setFenInput] = useState(initialFen ?? 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3')
  const [analyzedFen, setAnalyzedFen] = useState(fenInput)
  const [flipped, setFlipped] = useState(false)
  const [copiedFen, setCopiedFen] = useState(false)
  const [evalResult, setEvalResult] = useState<{
    fen: string
    score_cp: number
    best_move: string | null
    depth: number
    cached?: boolean
    source?: string
    local?: boolean
    tablebase?: TablebaseInfo
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [localEngine, setLocalEngine] = useLocalEngineSetting()

  const handleAnalyze = async (fenToAnalyze = fenInput) => {
    const trimmed = fenToAnalyze.trim()
    if (!trimmed) {
      setError('Введіть FEN-рядок.')
      return
    }

    try {
      new Chess(trimmed)
    } catch {
      setError('Некоректний FEN-запис позиції.')
      return
    }

    setLoading(true)
    setError('')
    setNotice('')
    if (localEngine) {
      try {
        const local = await analyseLocally(trimmed)
        setAnalyzedFen(trimmed)
        setEvalResult({ ...local, fen: trimmed, local: true })
        setLoading(false)
        return
      } catch {
        setNotice(LOCAL_ENGINE_FALLBACK_MESSAGE)
      }
    }
    try {
      const res = await fetch('/api/positions/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen: trimmed }),
      })
      const data = await safeJson<{
        fen: string
        score_cp: number
        best_move: string | null
        depth: number
        cached?: boolean
        source?: string
      }>(res, 'Помилка аналізу FEN.')
      if (!res.ok) throw new Error(data.error || 'Помилка аналізу FEN.')
      setAnalyzedFen(trimmed)
      setEvalResult(data)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const loadPreset = (fen: string) => {
    setFenInput(fen)
    handleAnalyze(fen)
  }

  // Opened from a recommendation (e.g. an endgame study): analyse it straight away.
  useEffect(() => {
    if (initialFen) loadPreset(initialFen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFen])

  const turn = analyzedFen.split(' ')[1] === 'w' ? 'w' : 'b'

  return (
    <div className="panel fen-panel">
      <div className="panel-header">
        <div>
          <h2>Аналіз позиції FEN</h2>
          <p className="panel-desc">
            Миттєвий аналіз довільної шахової позиції: хмарні бази оцінок Lichess і chessdb.cn, а якщо позиції там немає — Stockfish або локальний мінімакс-рушій.
          </p>
        </div>
      </div>

      <div className="fen-input-bar">
        <input
          type="text"
          className="input fen-input"
          aria-label="Позиція FEN"
          placeholder="Введіть FEN позиції..."
          value={fenInput}
          onChange={(e) => {
            setFenInput(e.target.value)
            setError('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !loading) handleAnalyze()
          }}
          spellCheck={false}
        />
        <button
          type="button"
          className="btn btn-primary"
          disabled={loading}
          onClick={() => handleAnalyze()}
        >
          {loading ? <LoaderCircle className="w-4 h-4 animate-spin mr-1" /> : <Search className="w-4 h-4 mr-1" />}
          Оцінити
        </button>
      </div>

      <LocalEngineToggle enabled={localEngine} onChange={setLocalEngine} />
      {notice && (
        <p className="local-engine-note" role="status">{notice}</p>
      )}

      {error && (
        <div className="alert alert-error mt-2">
          <AlertCircle className="w-4 h-4 mr-2" />
          <span>{error}</span>
        </div>
      )}

      {/* Preset buttons */}
      <div className="preset-buttons">
        <span className="preset-label">Позиції:</span>
        <button
          type="button"
          className="btn-pill"
          onClick={() => loadPreset('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')}
        >
          Початкова
        </button>
        <button
          type="button"
          className="btn-pill"
          onClick={() => loadPreset('r1b1kbnr/pppp1ppp/2n5/4q3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4')}
        >
          <Sparkles className="w-3.5 h-3.5 mr-1" /> Зівок ферзя (e5)
        </button>
        <button
          type="button"
          className="btn-pill"
          onClick={() => loadPreset('r1b2rk1/ppp2ppp/2n5/2bqp3/8/P2P1N2/1PPB1PPP/RN1QKB1R w KQ - 0 8')}
        >
          Морфі — Дюк
        </button>
      </div>

      <div className="fen-layout mt-6">
        <div>
          <div className="board-and-eval-wrapper">
            <EvalBar scoreCp={evalResult ? evalResult.score_cp : 0} orientation={flipped ? 'b' : 'w'} />
            <Board
              fen={analyzedFen}
              pgn=""
              orientation={flipped ? 'b' : 'w'}
              turn={turn}
              enabled={false}
              bestMove={evalResult?.best_move}
              showBestMove={true}
              onMove={() => { }}
            />
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label="Перевернути дошку"
              onClick={() => setFlipped((prev) => !prev)}
            >
              <ArrowUpDown className="w-4 h-4 mr-1" /> Перевернути
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label="Копіювати FEN"
              onClick={() => {
                navigator.clipboard?.writeText(analyzedFen).catch(() => {})
                setCopiedFen(true)
                setTimeout(() => setCopiedFen(false), 1500)
              }}
            >
              {copiedFen ? <Check className="w-4 h-4 mr-1" /> : <Copy className="w-4 h-4 mr-1" />}
              {copiedFen ? 'Скопійовано' : 'Копіювати FEN'}
            </button>
            <a
              className="btn btn-secondary btn-sm"
              href={`https://lichess.org/analysis/${encodeURIComponent(analyzedFen)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="w-4 h-4 mr-1" /> Відкрити в Lichess
            </a>
          </div>
        </div>

        {evalResult && (
          <div className="fen-result-card">
            <h3>Результат оцінки</h3>
            <div className="eval-metrics-grid">
              <div className="eval-metric-box">
                <span className="box-title">Оцінка позиції</span>
                <span className="box-val text-blue-400">
                  {evalResult.score_cp >= 9000
                    ? `Мат білим за ${Math.round((10000 - evalResult.score_cp) / 100)}`
                    : evalResult.score_cp <= -9000
                      ? `Мат чорним за ${Math.round((10000 + evalResult.score_cp) / 100)}`
                      : `${evalResult.score_cp > 0 ? '+' : ''}${(evalResult.score_cp / 100).toFixed(2)}`}
                </span>
                <span className="box-sub">у пішаках (з точки зору білих)</span>
              </div>

              <div className="eval-metric-box">
                <span className="box-title">Найкращий хід</span>
                <span className="box-val text-emerald-400 font-mono">
                  {evalResult.best_move || '—'}
                </span>
                <span className="box-sub">відображено стрілкою на дошці</span>
              </div>

              {evalResult.source === 'tablebase' ? (
              <div className="eval-metric-box" data-testid="tablebase-result">
                <span className="box-title">Таблиці ендшпілю</span>
                <span className="box-val">
                  {evalResult.tablebase ? tablebaseVerdict(evalResult.tablebase, evalResult.fen) : scoreVerdict(evalResult.score_cp)}
                </span>
                <span className="box-sub">
                  {evalResult.tablebase && evalResult.tablebase.category !== 'draw' && evalResult.tablebase.dtm !== null
                    && `Мат за ${pluralUk(Math.ceil(Math.abs(evalResult.tablebase.dtm) / 2), ['хід', 'ходи', 'ходів'])} · `}
                  {evalResult.tablebase && evalResult.tablebase.dtz !== null && evalResult.tablebase.category !== 'draw'
                    && `DTZ ${Math.abs(evalResult.tablebase.dtz)} · `}
                  Джерело: Syzygy (tablebase.lichess.org){evalResult.cached && ' (збережена оцінка)'}
                  {evalResult.tablebase && <span className="sr-only"> — {TB_RESULT[evalResult.tablebase.category]} для того, хто ходить</span>}
                </span>
              </div>
              ) : (
              <div className="eval-metric-box">
                <span className="box-title">Глибина аналізу</span>
                <span className="box-val">{pluralUk(evalResult.depth, ['напівхід', 'напівходи', 'напівходів'])}</span>
                <span className="box-sub">
                  Джерело: {evalResult.source === 'lichess'
                    ? 'Хмарна база Lichess'
                    : evalResult.source === 'chessdb'
                      ? 'Хмарна база chessdb.cn'
                    : evalResult.source === 'minimax'
                      ? 'Minimax з альфа-бета-відсіканням'
                      : evalResult.source === 'stockfish'
                        ? evalResult.local ? 'Stockfish (локально, у браузері)' : 'Stockfish'
                        : 'невідоме'}
                  {evalResult.cached && ' (збережена оцінка)'}
                </span>
              </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
