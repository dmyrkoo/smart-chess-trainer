import { formatUkNumber, formatUkPercent, gameForms, pluralUk } from '../lib/format-uk'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Chess, type Square } from 'chess.js'
import { BookmarkPlus, ChevronLeft, RotateCcw, Search } from 'lucide-react'
import { Board } from '../Board'
import { safeJson } from '../lib/safe-json'
import { detectEcoOpening } from '../../shared/eco'
import { formatEval } from '../../shared/pgn-export'
import { zobrist64 } from '../../shared/zobrist'
import type { OpeningTree, TreeMove } from '../../shared/opening-tree'
import type { CloudMove } from '../../shared/eval-adapter'
import type { MastersPosition, NoveltyCandidate } from '../../shared/masters'
import type { ScoutOpening } from '../../shared/lichess-games'
import type { OwnerColor } from '../../shared/sct-types'

type Cloud = { available: boolean; reason?: string; moves: CloudMove[] }
type Masters = MastersPosition & { available: boolean; reason?: string; novelties: NoveltyCandidate[]; novelties_available?: boolean }
type Scout = { username: string; total_games: number; score: number | null; openings: ScoutOpening[]; tree: OpeningTree }
type RepItem = { id: string; zobrist64: string; uci: string; san: string }

const opposite = (c: OwnerColor): OwnerColor => (c === 'w' ? 'b' : 'w')
const pctOf = (n: number, of: number) => `${of ? Math.round((n / of) * 100) : 0}%`
const pct = (score: number | null) => (score === null ? '—' : formatUkPercent(score * 100, 0))

const signedEval = (cp: number) => {
  const s = formatEval(cp).replace('.', ',')
  return cp > 0 && !s.startsWith('#') ? `+${s}` : s
}

async function getJson<T>(url: string, fallback: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init }).catch(() => {
    throw new Error('Немає зв’язку із сервером. Перевірте підключення.')
  })
  const data = await safeJson<T>(res, fallback)
  if (!res.ok) throw new Error(data.error || fallback)
  return data
}

function ResultBar({ m }: { m: TreeMove }) {
  const finished = m.wins + m.draws + m.losses
  if (!finished) return <span className="otree-muted">—</span>
  const w = (n: number) => `${(n / finished) * 100}%`
  return (
    <span className="otree-result">
      <span className="otree-bar" aria-hidden="true">
        <span className="otree-win" style={{ width: w(m.wins) }} />
        <span className="otree-draw" style={{ width: w(m.draws) }} />
        <span className="otree-loss" style={{ width: w(m.losses) }} />
      </span>
      <span>
        {pct(m.score)}
        <span className="sr-only"> — перемог {m.wins}, нічиїх {m.draws}, поразок {m.losses}</span>
      </span>
    </span>
  )
}

/**
 * Opening explorer: the player's own games or a Lichess opponent's games
 * (positions matched by 64-bit Zobrist keys, so transpositions merge), next to
 * chessdb.cn cloud moves. Moves can be added to the player's repertoire.
 */
export function OpeningTreePanel() {
  const [source, setSource] = useState<'mine' | 'scout'>('mine')
  /** Colour whose games are shown: mine in 'mine' mode, the opponent's in 'scout' mode. */
  const [color, setColor] = useState<OwnerColor>('w')
  const [path, setPath] = useState<string[]>([])
  const [tree, setTree] = useState<OpeningTree | null>(null)
  const [scout, setScout] = useState<Scout | null>(null)
  const [scoutInput, setScoutInput] = useState('')
  const [scoutUser, setScoutUser] = useState('')
  const [cloud, setCloud] = useState<Cloud | null>(null)
  const [masters, setMasters] = useState<Masters | null>(null)
  const [repertoire, setRepertoire] = useState<RepItem[]>([])
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')

  const fen = useMemo(() => {
    const chess = new Chess()
    for (const san of path) chess.move(san)
    return chess.fen()
  }, [path])
  const turn: OwnerColor = fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const myColor = source === 'mine' ? color : opposite(color)
  const myMove = turn === myColor
  const eco = detectEcoOpening(path)
  const repHere = repertoire.find((r) => r.zobrist64 === zobrist64(fen)) ?? null

  useEffect(() => {
    let active = true
    setError('')
    if (source === 'scout' && !scoutUser) {
      setTree(null)
      // A cancelled "my games" request never reaches its finally: clear the flag here.
      setLoading(false)
      return
    }
    setLoading(true)
    const url = source === 'mine'
      ? `/api/openings/tree?fen=${encodeURIComponent(fen)}&color=${color}`
      : `/api/scout/${encodeURIComponent(scoutUser)}?fen=${encodeURIComponent(fen)}&color=${color}`
    getJson<OpeningTree | Scout>(url, 'Не вдалося завантажити дерево дебютів.')
      .then((data) => {
        if (!active) return
        if ('tree' in data) {
          setScout(data)
          setTree(data.tree)
        } else {
          setScout(null)
          setTree(data)
        }
      })
      .catch((err) => {
        if (!active) return
        setTree(null)
        setScout(null)
        setError((err as Error).message)
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [fen, color, source, scoutUser, retry])

  useEffect(() => {
    let active = true
    setCloud(null)
    setMasters(null)
    const offline = { available: false, total: 0, white: 0, draws: 0, black: 0, opening: null, moves: [], novelties: [] }
    fetch(`/api/openings/cloud?fen=${encodeURIComponent(fen)}`)
      .then((res) => safeJson<Cloud>(res, '').then((data) => (res.ok ? data : { available: false, moves: [] })))
      .then((data) => active && setCloud(data))
      .catch(() => active && setCloud({ available: false, moves: [] }))
      // Masters second: the novelty finder reuses the chessdb.cn answer cached by the first call.
      .then(() => (active ? fetch(`/api/openings/masters?fen=${encodeURIComponent(fen)}`) : null))
      .then((res) => res && safeJson<Masters>(res, '').then((data) => (res.ok ? data : offline)))
      .then((data) => active && data && setMasters(data))
      .catch(() => active && setMasters(offline))
    return () => {
      active = false
    }
  }, [fen, retry])

  const loadRepertoire = useCallback(() => {
    getJson<{ items: RepItem[] }>(`/api/repertoire?color=${myColor}`, '')
      .then((data) => setRepertoire(data.items))
      .catch(() => setRepertoire([]))
  }, [myColor])
  useEffect(loadRepertoire, [loadRepertoire, retry])

  const addToRepertoire = async (san: string) => {
    setNotice('')
    try {
      await getJson('/api/repertoire', 'Не вдалося додати хід у репертуар.', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ color: myColor, line: path, san }),
      })
      setNotice(`${san} додано в репертуар ${myColor === 'w' ? 'білими' : 'чорними'}.`)
      loadRepertoire()
    } catch (err) {
      setNotice((err as Error).message)
    }
  }

  const play = (san: string) => setPath((p) => [...p, san])
  const onBoardMove = (from: Square, to: Square, promotion?: string) => {
    try {
      play(new Chess(fen).move({ from, to, promotion }).san)
    } catch {
      // Illegal move: the board keeps the position.
    }
  }

  const switchSource = (next: 'mine' | 'scout') => {
    setSource(next)
    setPath([])
    setNotice('')
  }

  const cloudByUci = new Map((cloud?.moves ?? []).map((m) => [m.uci, m]))
  const bestCloud = cloud?.moves[0]
  // aidachess-style hint: the player's most common move here is clearly worse than the cloud's best.
  const hint = (() => {
    if (source !== 'mine' || !tree?.my_turn) return null
    const mine = tree.moves[0]
    const cm = mine && cloudByUci.get(mine.uci)
    if (!mine || !cm || !bestCloud || bestCloud.uci === mine.uci) return null
    const loss = turn === 'w' ? bestCloud.score_cp - cm.score_cp : cm.score_cp - bestCloud.score_cp
    return loss >= 50 ? { mine, best: bestCloud, loss } : null
  })()

  const colorWord = color === 'w' ? 'білими' : 'чорними'
  const repCell = (uci: string, san: string) =>
    repHere?.uci === uci ? (
      <span className="otree-rep-mark">✓ репертуар</span>
    ) : (
      <button type="button" className="otree-add" aria-label={`Додати ${san} у репертуар`} title="Додати в репертуар" onClick={() => addToRepertoire(san)}>
        <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
      </button>
    )

  return (
    <div className="panel otree-panel">
      <div className="panel-header">
        <div>
          <h2>Дерево дебютів</h2>
          <p className="panel-desc">
            Ходи з ваших партій або з партій суперника на Lichess для кожної позиції (з урахуванням перестановок ходів)
            поряд з оцінками хмарної бази chessdb.cn. Свої відповіді додавайте в репертуар для тренування.
          </p>
        </div>
      </div>

      <div className="otree-toolbar">
        <div className="otree-seg" role="group" aria-label="Чиї партії">
          <button type="button" aria-pressed={source === 'mine'} onClick={() => switchSource('mine')}>Мої партії</button>
          <button type="button" aria-pressed={source === 'scout'} onClick={() => switchSource('scout')}>Суперник</button>
        </div>
        <div className="otree-seg" role="group" aria-label={source === 'mine' ? 'Колір моїх фігур' : 'Колір фігур суперника'}>
          <button type="button" aria-pressed={color === 'w'} onClick={() => setColor('w')}>Білими</button>
          <button type="button" aria-pressed={color === 'b'} onClick={() => setColor('b')}>Чорними</button>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" disabled={!path.length} onClick={() => setPath((p) => p.slice(0, -1))}>
          <ChevronLeft className="w-4 h-4 mr-1" /> Назад
        </button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={!path.length} onClick={() => setPath([])}>
          <RotateCcw className="w-4 h-4 mr-1" /> На початок
        </button>
      </div>

      {source === 'scout' && (
        <form
          className="otree-scout-form"
          onSubmit={(e) => {
            e.preventDefault()
            setPath([])
            setScoutUser(scoutInput.trim())
          }}
        >
          <label className="lichess-field">
            <span>Суперник на Lichess</span>
            <input
              className="input"
              value={scoutInput}
              onChange={(e) => setScoutInput(e.target.value)}
              placeholder="нікнейм"
              autoComplete="off"
              spellCheck={false}
              required
              pattern="[A-Za-z0-9][A-Za-z0-9_\-]{1,29}"
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={!scoutInput.trim() || loading}>
            <Search className="w-4 h-4 mr-2" /> {loading && scoutUser ? 'Завантаження…' : 'Підготуватися'}
          </button>
        </form>
      )}

      <div className="otree-layout">
        <div className="otree-board">
          <Board fen={fen} pgn="" orientation={myColor} turn={turn} enabled={true} bestMove={bestCloud?.uci ?? null} showBestMove={false} onMove={onBoardMove} />
        </div>

        <div className="otree-side">
          <nav className="otree-path" aria-label="Поточна лінія">
            {path.length === 0 ? (
              <span className="otree-muted">Початкова позиція</span>
            ) : (
              path.map((san, i) => (
                <button key={i} type="button" className="otree-ply" onClick={() => setPath(path.slice(0, i + 1))}>
                  {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}{san}
                </button>
              ))
            )}
          </nav>
          {eco && (
            <p className="otree-eco"><span className="mstat-eco">{eco.code}</span> {eco.name}</p>
          )}

          {error && <p className="mstat-note" role="alert">{error}</p>}
          {(error || (cloud && !cloud.available && cloud.reason !== 'offline_mode')
            || (masters && !masters.available && masters.reason !== 'offline_mode')) && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={loading}
              onClick={() => setRetry((n) => n + 1)}>
              Спробувати ще раз
            </button>
          )}
          {notice && <p className="lichess-msg" role="status">{notice}</p>}

          {source === 'scout' && scout && path.length === 0 && (
            <table className="mstat-table otree-table" data-testid="scout-openings">
              <caption>
                {scout.username} {colorWord}: {pluralUk(scout.total_games, gameForms)}, результат {pct(scout.score)}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Дебют</th>
                  <th scope="col">Партій</th>
                  <th scope="col">Результат</th>
                </tr>
              </thead>
              <tbody>
                {scout.openings.map((o) => {
                  const weak = o.games >= 3 && o.score !== null && o.score <= 0.4
                  return (
                    <tr key={`${o.eco}|${o.name}`}>
                      <th scope="row"><span className="mstat-eco">{o.eco}</span> {o.name}</th>
                      <td>{o.games}</td>
                      <td className={weak ? 'otree-bad' : undefined}>
                        {pct(o.score)}{weak && ' · слабке місце'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}

          {myMove && (source === 'mine' || scoutUser) && (
            <p className="otree-rep">
              {repHere
                ? <>Ваш хід у репертуарі: <b>{repHere.san}</b></>
                : 'Для цієї позиції в репертуарі ще немає ходу — додайте кнопкою праворуч від ходу.'}
            </p>
          )}

          {hint && (
            <p className="otree-hint" role="note">
              Тут ви найчастіше грали <b>{hint.mine.san}</b>, а chessdb.cn вважає кращим <b>{hint.best.san}</b>{' '}
              (різниця ≈ {formatUkNumber(hint.loss / 100, 1)} пішака).
            </p>
          )}

          {(source === 'mine' || scoutUser) && (
            <>
              <table className="mstat-table otree-table" data-testid="opening-tree">
                <caption>
                  {source === 'mine' ? 'Мої партії' : `Партії ${scoutUser}`} {tree ? `(${tree.games})` : ''} ·{' '}
                  {myMove ? 'мій хід' : 'хід суперника'}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Хід</th>
                    <th scope="col">Партій</th>
                    <th scope="col">Результат</th>
                    {source === 'mine' && <th scope="col">Помилки</th>}
                    <th scope="col">chessdb.cn</th>
                    {myMove && <th scope="col"><span className="sr-only">Репертуар</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {tree?.moves.map((m) => {
                    const cm = cloudByUci.get(m.uci)
                    const errors = m.blunders + m.mistakes + m.inaccuracies
                    return (
                      <tr key={m.uci}>
                        <th scope="row">
                          <button type="button" className="otree-move" onClick={() => play(m.san)}>
                            {m.san}{bestCloud?.uci === m.uci && <span title="Найкращий хід за chessdb.cn"> ★</span>}
                          </button>
                        </th>
                        <td>{m.games}</td>
                        <td><ResultBar m={m} /></td>
                        {source === 'mine' && (
                          <td className={m.blunders ? 'otree-bad' : undefined}>
                            {errors ? `${m.blunders}/${m.mistakes}/${m.inaccuracies}` : '—'}
                          </td>
                        )}
                        <td>{cm ? signedEval(cm.score_cp) : '—'}</td>
                        {myMove && <td>{repCell(m.uci, m.san)}</td>}
                      </tr>
                    )
                  })}
                  {tree && tree.moves.length === 0 && (
                    <tr>
                      <td colSpan={6} className="otree-muted">
                        {source === 'mine'
                          ? `У ваших партіях ${colorWord} цієї позиції немає.`
                          : `У партіях ${scoutUser} ${colorWord} цієї позиції немає.`}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {source === 'mine' && <p className="otree-legend">Зівки / помилки / неточності (лише ваші ходи).</p>}
              {source === 'scout' && <p className="otree-legend">Результат — з погляду суперника. Останні 100 партій з Lichess.</p>}
            </>
          )}

          <section className="otree-masters" aria-labelledby="otree-masters-title" data-testid="opening-masters">
            <h4 id="otree-masters-title" className="foryou-sub">
              Майстри (Lichess){masters?.available ? ` · ${pluralUk(masters.total, gameForms)}` : ''}
              {masters?.opening && <span className="otree-muted"> · {masters.opening.eco} {masters.opening.name}</span>}
            </h4>
            {masters === null && <p className="otree-muted">Завантаження…</p>}
            {masters && !masters.available && (
              <p className="otree-muted">{masters.reason === 'offline_mode' ? 'База майстрів вимкнена в цьому режимі.' : 'База майстрів зараз недоступна.'}</p>
            )}
            {masters?.available && masters.total === 0 && <p className="otree-muted">Майстри цієї позиції не грали.</p>}
            {masters?.available && masters.total > 0 && (
              <table className="mstat-table otree-table">
                <caption className="sr-only">Ходи майстрів</caption>
                <thead>
                  <tr>
                    <th scope="col">Хід</th>
                    <th scope="col">Партій</th>
                    <th scope="col">Білі / нічия / чорні</th>
                  </tr>
                </thead>
                <tbody>
                  {masters.moves.slice(0, 6).map((m) => (
                    <tr key={m.uci}>
                      <th scope="row"><button type="button" className="otree-move" onClick={() => play(m.san)}>{m.san}</button></th>
                      <td>{formatUkPercent((m.games / masters.total) * 100, 0)} <span className="otree-muted">({m.games})</span></td>
                      <td>
                        <span className="otree-wdb" role="img" aria-label={`білі ${pctOf(m.white, m.games)}, нічия ${pctOf(m.draws, m.games)}, чорні ${pctOf(m.black, m.games)}`}>
                          <span className="otree-wdb-w" style={{ width: pctOf(m.white, m.games) }} />
                          <span className="otree-wdb-d" style={{ width: pctOf(m.draws, m.games) }} />
                          <span className="otree-wdb-b" style={{ width: pctOf(m.black, m.games) }} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {masters?.available && masters.novelties.length > 0 && (
              <div className="otree-novelties" data-testid="novelties">
                <h4 className="foryou-sub">Сюрпризи: сильні ходи, яких майстри майже не грають</h4>
                <ul>
                  {masters.novelties.slice(0, 5).map((n) => (
                    <li key={n.uci}>
                      <button type="button" className="otree-move" onClick={() => play(n.san)}>{n.san}</button>
                      <span className={n.kind === 'novelty' ? 'otree-badge otree-badge-new' : 'otree-badge'}>{n.kind === 'novelty' ? 'новинка' : 'рідкісний'}</span>
                      <span className="otree-muted">
                        {signedEval(n.score_cp)}{n.loss_cp > 0 ? ` (−${formatUkNumber(n.loss_cp / 100, 2)} від найкращого)` : ' (на рівні найкращого)'}
                        {' · '}майстри: {n.masters_games ? `${pluralUk(n.masters_games, gameForms)} (${formatUkPercent(n.masters_share * 100, 1)})` : 'жодної партії'}
                      </span>
                      {myMove && repCell(n.uci, n.san)}
                    </li>
                  ))}
                </ul>
                <p className="otree-legend">Ідея — The Grand Novelty Grinder (S. Kiminki, Apache-2.0); оцінки chessdb.cn, частоти — база майстрів Lichess.</p>
              </div>
            )}
          </section>

          <table className="mstat-table otree-table" data-testid="opening-cloud">
            <caption>chessdb.cn — ходи хмарної бази</caption>
            <thead>
              <tr>
                <th scope="col">Хід</th>
                <th scope="col">Оцінка</th>
                <th scope="col">Позначка</th>
                {myMove && <th scope="col"><span className="sr-only">Репертуар</span></th>}
              </tr>
            </thead>
            <tbody>
              {cloud === null && (
                <tr><td colSpan={4} className="otree-muted">Завантаження…</td></tr>
              )}
              {cloud && !cloud.available && (
                <tr><td colSpan={4} className="otree-muted">
                  {cloud.reason === 'offline_mode' ? 'Хмарна база вимкнена в цьому режимі.' : 'chessdb.cn зараз недоступна.'}
                </td></tr>
              )}
              {cloud?.available && cloud.moves.length === 0 && (
                <tr><td colSpan={4} className="otree-muted">Позиції немає в базі chessdb.cn.</td></tr>
              )}
              {cloud?.moves.slice(0, 8).map((m) => (
                <tr key={m.uci}>
                  <th scope="row">
                    <button type="button" className="otree-move" onClick={() => play(m.san)}>{m.san}</button>
                  </th>
                  <td>{signedEval(m.score_cp)}</td>
                  <td>{m.note || '—'}</td>
                  {myMove && <td>{repCell(m.uci, m.san)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
