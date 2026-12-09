import { useLanguage } from '../language'
import { gameForms, pluralUk } from '../lib/format-uk'
import { useState, useRef } from 'react'
import { Upload, FileUp, Sparkles, AlertCircle, Layers } from 'lucide-react'
import { splitMultiPgn } from '../../shared/pgn-parser.ts'
import type { GameSummary } from '../../shared/sct-types.ts'
import { safeJson } from '../lib/safe-json.ts'
import { LichessImportCard } from './LichessImportCard'

export interface ImportPanelProps {
  onImportSuccess: (game: GameSummary) => void
  onBatchSuccess?: (games: GameSummary[]) => void
  onBookImported?: () => void
}

const SAMPLE_PGNS = {
  opera: `[Event "The Opera Game"]
[Site "Paris"]
[Date "1858.10.21"]
[White "Morphy, Paul"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  kasparov: `[Event "Kasparov's Immortal"]
[Site "Wijk aan Zee"]
[Date "1999.01.20"]
[White "Kasparov, Garry"]
[Black "Topalov, Veselin"]
[Result "1-0"]

1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 Rd3 40. Qa8 c3 41. Qa4+ Ke1 42. f4 f5 43. Kc1 Rd2 44. Qa7 1-0`,
}

const SAMPLE_BOOK = `[Event "Мат у 1: остання горизонталь"]
[SetUp "1"]
[FEN "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"]
[Theme "back-rank"]
[Level "1"]

1. Ra8#

[Event "Виделка: король і ферзь"]
[SetUp "1"]
[FEN "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1"]
[Theme "fork"]
[Level "2"]

1. Bxf7+

[Event "Пішак у ферзі"]
[SetUp "1"]
[FEN "8/4P3/8/8/8/8/8/K6k w - - 0 1"]
[Theme "promotion"]
[Level "1"]

1. e8=Q`

export function ImportPanel({ onImportSuccess, onBatchSuccess, onBookImported }: ImportPanelProps) {
  const { t, language } = useLanguage()
  const [mode, setMode] = useState<'games' | 'book'>('games')
  const [pgnText, setPgnText] = useState('')
  const [color, setColor] = useState<'w' | 'b'>('w')
  const [isDragging, setIsDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [importNotice, setImportNotice] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const detectedGames = splitMultiPgn(pgnText)
  const isMultiPgn = detectedGames.length > 1

  const handleFile = (file: File) => {
    if (!file.name.endsWith('.pgn') && !file.name.endsWith('.txt')) {
      setError(t("Підтримуються тільки файли .pgn або .txt."))
      return
    }
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      if (text) {
        setPgnText(text)
        setError('')
        const count = splitMultiPgn(text).length
        if (mode === 'book') {
          setImportNotice(
            count > 1
              ? language === 'en'
                ? `${count} entries. Import includes entries with [SetUp "1"] and [FEN].`
                : `У файлі ${pluralUk(count, ['запис', 'записи', 'записів'])}. Імпортуємо ті, що містять [SetUp "1"] і [FEN].`
              : t("Файл завантажено. Перевірте, що він містить [SetUp \"1\"] і [FEN]."),
          )
        } else if (count > 1) {
          setImportNotice(language === 'en'
            ? `${count} games. Choose “Import all” to import the file.`
            : `У файлі ${pluralUk(count, gameForms)}. Натисніть «Імпортувати всі» для пакетного завантаження.`)
        } else {
          setImportNotice('')
        }
      }
    }
    reader.readAsText(file)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0])
    }
  }

  const submitSingle = async () => {
    if (!pgnText.trim()) {
      setError(t("Введіть або перетягніть PGN запис партії."))
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/games/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pgn: pgnText, color }),
      })
      const data = await safeJson<GameSummary>(res, t("Помилка імпорту партії."))
      if (!res.ok) throw new Error(data.error || t("Помилка імпорту партії."))
      onImportSuccess(data)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submitBatch = async () => {
    if (!pgnText.trim()) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/games/import-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pgn: pgnText, color }),
      })
      const data = await safeJson<{ games?: GameSummary[] }>(res, t("Помилка пакетного імпорту."))
      if (!res.ok) throw new Error(data.error || t("Помилка пакетного імпорту."))
      if (data.games && data.games.length > 0) {
        if (onBatchSuccess) onBatchSuccess(data.games)
        onImportSuccess(data.games[0])
      } else {
        setError(t("Не вдалося імпортувати жодної партії з файлу."))
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submitBook = async () => {
    if (!pgnText.trim()) {
      setError(t("Введіть PGN-книгу вправ або перетягніть її сюди."))
      return
    }
    setBusy(true)
    setError('')
    setImportNotice('')
    try {
      const res = await fetch('/api/puzzles/import-book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pgn: pgnText }),
      })
      const data = await safeJson<{
        imported_count?: number
        duplicates_count?: number
        invalid_count?: number
      }>(res, t("Не вдалося імпортувати книгу вправ."))
      if (!res.ok) throw new Error(data.error || t("Не вдалося імпортувати книгу вправ."))
      setImportNotice(
        language === 'en'
          ? `Imported: ${data.imported_count ?? 0}. Duplicates: ${data.duplicates_count ?? 0}. Invalid: ${data.invalid_count ?? 0}.`
          : `Готово: додано вправ — ${data.imported_count ?? 0}, дублікатів — ${data.duplicates_count ?? 0}, з помилками — ${data.invalid_count ?? 0}.`,
      )
      setPgnText('')
      onBookImported?.()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel import-panel">
      <div className="panel-header">
        <div>
          <h2>{mode === 'book' ? t("Імпорт книги вправ") : t("Імпорт партій та навчальних баз")}</h2>
          <p className="panel-desc">
            {mode === 'book'
              ? t("Завантажте PGN-книгу, де кожна вправа має [SetUp \"1\"], [FEN] і ходи-розв’язки в основній лінії.")
              : t("Завантажуйте окремі партії або багатопартійні PGN-книги: перетягніть файл, виберіть його або завантажте з Lichess чи Chess.com.")}
          </p>
        </div>
      </div>

      <div className="import-mode-toggle" role="tablist" aria-label={t("Режим імпорту")}>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'games'}
          className={`btn-choice ${mode === 'games' ? 'active' : ''}`}
          onClick={() => {
            setMode('games')
            setError('')
            setImportNotice('')
          }}
        >
          {t("Партії")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'book'}
          className={`btn-choice ${mode === 'book' ? 'active' : ''}`}
          onClick={() => {
            setMode('book')
            setError('')
            setImportNotice('')
          }}
        >
          {t("Книга вправ (PGN)")}
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {importNotice && (
        <div className="alert alert-info">
          <Layers className="w-5 h-5 flex-shrink-0" />
          <span>{importNotice}</span>
        </div>
      )}

      {/* Drag & Drop Zone */}
      <div
        className={`dropzone ${isDragging ? 'dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pgn,.txt"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              handleFile(e.target.files[0])
            }
          }}
        />
        <FileUp className="w-10 h-10 dropzone-icon" />
        <div className="dropzone-text">
          <strong>{t("Перетягніть сюди файл .pgn")}</strong>{" " + t("або натисніть для вибору з диска")}
        </div>
        <span className="dropzone-hint">
          {mode === 'book'
            ? t("Кожна вправа: [SetUp \"1\"], [FEN \"…\"], тема та ходи-розв’язки")
            : t("Підтримуються окремі партії та багатопартійні PGN-книги")}
        </span>
      </div>

      {/* Manual PGN textarea */}
      <div className="form-group mt-4">
        <label htmlFor="pgn-textarea">{t("Текст PGN або FEN:")}</label>
        <textarea
          id="pgn-textarea"
          rows={7}
          className="pgn-input"
          placeholder="[Event &quot;Casual Game&quot;]&#10;1. e4 e5 2. Nf3 Nc6 3. Bc4..."
          value={pgnText}
          onChange={(e) => {
            setPgnText(e.target.value)
            setError('')
          }}
          spellCheck={false}
        />
      </div>

      <div className="import-controls">
        {mode === 'games' ? (
          <div className="color-selector">
            <span>{t("Грати/аналізувати за:")}</span>
            <button
              type="button"
              className={`btn-choice ${color === 'w' ? 'active' : ''}`}
              onClick={() => setColor('w')}
            >
              {t("⚪ Білі")}
            </button>
            <button
              type="button"
              className={`btn-choice ${color === 'b' ? 'active' : ''}`}
              onClick={() => setColor('b')}
            >
              {t("⚫ Чорні")}
            </button>
          </div>
        ) : (
          <p className="panel-desc import-book-hint">
            {t("Вправи з книги з’являться у розділі «Вправи» та підпадають під розклад повторень.")}
          </p>
        )}

        <div className="import-actions">
          {mode === 'book' ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={submitBook}
            >
              <Layers className="w-4 h-4 mr-2" />
              {busy ? t("Імпортування…") : t("Імпортувати книгу вправ")}
            </button>
          ) : isMultiPgn ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={submitBatch}
            >
              <Layers className="w-4 h-4 mr-2" />
              {busy ? t("Імпортування…") : language === 'en'
                ? `Import all (${detectedGames.length} games)`
                : `Імпортувати всі (${pluralUk(detectedGames.length, gameForms)})`}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={submitSingle}
            >
              <Upload className="w-4 h-4 mr-2" />
              {busy ? t("Аналіз…") : t("Імпортувати та проаналізувати")}
            </button>
          )}
        </div>
      </div>

      {/* Quick samples */}
      {mode === 'book' ? (
        <div className="sample-presets">
          <span className="sample-label">{t("Спробувати приклад:")}</span>
          <button
            type="button"
            className="btn-pill"
            onClick={() => {
              setPgnText(SAMPLE_BOOK)
              setError('')
              setImportNotice('')
            }}
          >
            <Sparkles className="w-3.5 h-3.5 mr-1" />{" " + t("Книга з 3 вправ")}
          </button>
        </div>
      ) : (
        <div className="sample-presets">
          <span className="sample-label">{t("Спробувати шедеври:")}</span>
          <button
            type="button"
            className="btn-pill"
            onClick={() => {
              setPgnText(SAMPLE_PGNS.opera)
              setColor('w')
              setError('')
              setImportNotice('')
            }}
          >
            <Sparkles className="w-3.5 h-3.5 mr-1" />{" " + t("Оперна партія (Морфі)")}
          </button>
          <button
            type="button"
            className="btn-pill"
            onClick={() => {
              setPgnText(SAMPLE_PGNS.kasparov)
              setColor('w')
              setError('')
              setImportNotice('')
            }}
          >
            <Sparkles className="w-3.5 h-3.5 mr-1" />{" " + t("Безсмертна партія Каспарова")}
          </button>
        </div>
      )}

      {mode === 'games' && <LichessImportCard onImported={() => onBatchSuccess?.([])} />}
    </div>
  )
}
