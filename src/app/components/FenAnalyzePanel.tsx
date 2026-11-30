import { useState } from 'react'
import { Chess } from 'chess.js'
import { Search, LoaderCircle, AlertCircle, Sparkles, ArrowUpDown, Copy, Check, ExternalLink } from 'lucide-react'
import { Board } from '../Board'
import { EvalBar } from './EvalBar'
import { safeJson } from '../lib/safe-json'
import { analyseLocally, useLocalEngineSetting, LOCAL_ENGINE_FALLBACK_MESSAGE } from '../lib/stockfish-engine'
import { LocalEngineToggle } from './LocalEngineToggle'

export function FenAnalyzePanel() {
  const [fenInput, setFenInput] = useState('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3')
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
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [localEngine, setLocalEngine] = useLocalEngineSetting()

  const handleAnalyze = async (fenToAnalyze = fenInput) => {
    const trimmed = fenToAnalyze.trim()
    if (!trimmed) {
      setError('Введіть FEN рядок.')
      return
    }

    try {
      new Chess(trimmed)
    } catch {
      setError('Невалідний FEN запис позиції.')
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

  const turn = analyzedFen.split(' ')[1] === 'w' ? 'w' : 'b'

  return (
    <div className="panel fen-panel">
      <div className="panel-header">
        <div>
          <h2>Калькулятор оцінки FEN (Lichess Cloud + Minimax)</h2>
          <p className="panel-desc">
            Миттєвий аналіз довільної шахової позиції за допомогою хмарної бази оцінок Lichess та локального мінімакс-рушія.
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
          Морфі vs Дюк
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

              <div className="eval-metric-box">
                <span className="box-title">Глибина аналізу</span>
                <span className="box-val">{evalResult.depth} напівходів</span>
                <span className="box-sub">
                  Джерело: {evalResult.source === 'lichess'
                    ? 'Lichess Cloud Database'
                    : evalResult.source === 'minimax'
                      ? 'Minimax Alpha-Beta'
                      : evalResult.source === 'stockfish'
                        ? evalResult.local ? 'Stockfish (локально, у браузері)' : 'Stockfish'
                        : 'невідоме'}
                  {evalResult.cached && ' (з кешу D1)'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
