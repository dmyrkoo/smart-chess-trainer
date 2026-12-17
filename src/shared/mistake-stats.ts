import { detectEcoOpening } from './eco.ts'
import { ecoFamily, isTimeTrouble } from './pgn-meta.ts'
import { THEME_PRIORITY, type TacticTheme } from './tactics.ts'

export type ErrorKind = 'blunder' | 'mistake' | 'inaccuracy'
export type GamePhase = 'opening' | 'middlegame' | 'endgame'

export type ErrorCounts = Record<ErrorKind, number>

export interface MistakeRow {
  game_id: string
  half_move: number
  category: string
  /** Normalized FEN of the position before the move. */
  fen_before: string
  /** Player's remaining clock after the move ([%clk]), when the PGN had clocks. */
  clock_ms?: number | null
  /** Base time of the game's time control, ms. */
  time_base_ms?: number | null
  /** Motif of the best move the player missed ('quiet' when none). */
  missed_theme?: string | null
  /** Motif of the opponent's best reply the move allowed ('quiet' when none). */
  allowed_theme?: string | null
}

export interface ThemeStat {
  theme: TacticTheme
  /** Errors where the player missed this motif. */
  missed: number
  /** Errors where the player allowed this motif to the opponent. */
  allowed: number
}

export interface OpeningMoveRow {
  game_id: string
  half_move: number
  san: string
}

export interface OpeningStat extends ErrorCounts {
  eco: string
  name: string
  games: number
}

export interface MistakeStats {
  games: number
  totals: ErrorCounts
  /** Errors made with the clock below the time-trouble threshold. */
  time_trouble: ErrorCounts
  /** Errors that had clock data at all (denominator for time_trouble). */
  clocked_errors: number
  /** Own errors by tactical motif, most frequent first. */
  by_theme: ThemeStat[]
  /** Errors with no motif on either side (strategic or calculation errors). */
  quiet_errors: number
  by_phase: Record<GamePhase, ErrorCounts>
  by_opening: OpeningStat[]
}

const KINDS: ErrorKind[] = ['blunder', 'mistake', 'inaccuracy']
const OPENING_PLIES = 20
const ENDGAME_PIECES = 6

const zero = (): ErrorCounts => ({ blunder: 0, mistake: 0, inaccuracy: 0 })

/** Opening = first 10 moves; endgame = at most 6 queens/rooks/bishops/knights left; otherwise middlegame. */
export function gamePhase(halfMove: number, fenBefore: string): GamePhase {
  if (halfMove <= OPENING_PLIES) return 'opening'
  const board = fenBefore.split(' ')[0] ?? ''
  const pieces = (board.match(/[qrbnQRBN]/g) || []).length
  return pieces <= ENDGAME_PIECES ? 'endgame' : 'middlegame'
}

/**
 * Aggregates a player's own classified errors by type, game phase and ECO opening.
 * `mistakes` must already be filtered to the player's side; `openingMoves` holds
 * the first plies of every game (used for ECO detection).
 */
export function aggregateMistakes(
  gameIds: string[],
  mistakes: MistakeRow[],
  openingMoves: OpeningMoveRow[],
  topOpenings = 8,
  /** ECO codes from the PGN tags, by game id; preferred over move-based detection. */
  ecoTags: Map<string, string | null> = new Map(),
): MistakeStats {
  const sans = new Map<string, OpeningMoveRow[]>()
  for (const m of openingMoves) {
    const list = sans.get(m.game_id) ?? []
    list.push(m)
    sans.set(m.game_id, list)
  }
  const openingOf = new Map<string, { eco: string; name: string }>()
  for (const id of gameIds) {
    const tag = ecoTags.get(id)
    const family = tag ? ecoFamily(tag) : null
    if (family) {
      openingOf.set(id, family)
      continue
    }
    const list = (sans.get(id) ?? []).sort((a, b) => a.half_move - b.half_move).map((m) => m.san)
    const eco = detectEcoOpening(list)
    openingOf.set(id, eco ? { eco: eco.code, name: eco.name } : { eco: '—', name: 'Невідомий дебют' })
  }

  const totals = zero()
  const themes = new Map<TacticTheme, ThemeStat>()
  let quiet = 0
  const isTheme = (t: string | null | undefined): t is TacticTheme => !!t && (THEME_PRIORITY as string[]).includes(t)
  const timeTrouble = zero()
  let clocked = 0
  const byPhase: Record<GamePhase, ErrorCounts> = { opening: zero(), middlegame: zero(), endgame: zero() }
  const byOpening = new Map<string, OpeningStat>()
  for (const id of gameIds) {
    const o = openingOf.get(id)!
    const key = `${o.eco}|${o.name}`
    const stat = byOpening.get(key) ?? { eco: o.eco, name: o.name, games: 0, ...zero() }
    stat.games++
    byOpening.set(key, stat)
  }

  for (const m of mistakes) {
    if (!KINDS.includes(m.category as ErrorKind)) continue
    const kind = m.category as ErrorKind
    totals[kind]++
    if (isTheme(m.missed_theme)) {
      const t = themes.get(m.missed_theme) ?? { theme: m.missed_theme, missed: 0, allowed: 0 }
      t.missed++
      themes.set(m.missed_theme, t)
    }
    if (isTheme(m.allowed_theme)) {
      const t = themes.get(m.allowed_theme) ?? { theme: m.allowed_theme, missed: 0, allowed: 0 }
      t.allowed++
      themes.set(m.allowed_theme, t)
    }
    if (!isTheme(m.missed_theme) && !isTheme(m.allowed_theme)) quiet++
    if (typeof m.clock_ms === 'number') {
      clocked++
      if (isTimeTrouble(m.clock_ms, m.time_base_ms)) timeTrouble[kind]++
    }
    byPhase[gamePhase(m.half_move, m.fen_before)][kind]++
    const o = openingOf.get(m.game_id)
    if (o) byOpening.get(`${o.eco}|${o.name}`)![kind]++
  }

  const errors = (s: ErrorCounts) => s.blunder + s.mistake + s.inaccuracy
  const by_opening = [...byOpening.values()]
    .sort((a, b) => errors(b) - errors(a) || b.games - a.games || a.eco.localeCompare(b.eco))
    .slice(0, topOpenings)

  const by_theme = [...themes.values()].sort((a, b) => b.missed + b.allowed - (a.missed + a.allowed) || a.theme.localeCompare(b.theme))
  return { games: gameIds.length, totals, time_trouble: timeTrouble, clocked_errors: clocked, by_theme, quiet_errors: quiet, by_phase: byPhase, by_opening }
}
