/**
 * Masters opening explorer (explorer.lichess.org/masters) and a novelty finder.
 *
 * Idea credit: "The Grand Novelty Grinder" by Sami Kiminki (Apache-2.0) looks for
 * engine-approved moves that masters rarely or never played. This is an
 * independent re-implementation on SCT's own sources: chessdb.cn provides the
 * engine-approved candidates, the Lichess masters database the frequencies.
 */
import type { CloudMove } from './eval-adapter.ts'
import { SCT_USER_AGENT } from './lichess-games.ts'

export const MASTERS_URL = 'https://explorer.lichess.org/masters'

export interface MastersMove {
  uci: string
  san: string
  games: number
  white: number
  draws: number
  black: number
  average_rating: number | null
}

export interface MastersPosition {
  total: number
  white: number
  draws: number
  black: number
  opening: { eco: string; name: string } | null
  moves: MastersMove[]
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Master games through this position (null on errors; an unknown position has total 0). */
export async function fetchMastersPosition(fen: string, timeoutMs = 4000, retries = 2): Promise<MastersPosition | null> {
  const url = `${MASTERS_URL}?fen=${encodeURIComponent(fen)}&moves=30&topGames=0`
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      // eslint-disable-next-line no-await-in-loop
      const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json', 'User-Agent': SCT_USER_AGENT } })
      if (res.ok) {
        // eslint-disable-next-line no-await-in-loop
        const d = (await res.json()) as {
          white?: number; draws?: number; black?: number
          opening?: { eco?: string; name?: string } | null
          moves?: Array<{ uci?: string; san?: string; white?: number; draws?: number; black?: number; averageRating?: number }>
        }
        const white = d.white ?? 0
        const draws = d.draws ?? 0
        const black = d.black ?? 0
        return {
          total: white + draws + black,
          white,
          draws,
          black,
          opening: d.opening?.eco && d.opening.name ? { eco: d.opening.eco, name: d.opening.name } : null,
          moves: (d.moves ?? [])
            .filter((m) => m.uci && m.san)
            .map((m) => ({
              uci: m.uci!,
              san: m.san!,
              white: m.white ?? 0,
              draws: m.draws ?? 0,
              black: m.black ?? 0,
              games: (m.white ?? 0) + (m.draws ?? 0) + (m.black ?? 0),
              average_rating: typeof m.averageRating === 'number' ? m.averageRating : null,
            })),
        }
      }
      if (res.status !== 429 && res.status < 500) return null
    } catch {
      // Dropped connection or timeout: retry below.
    } finally {
      clearTimeout(timer)
    }
    // eslint-disable-next-line no-await-in-loop
    if (attempt < retries) await sleep(400 * (attempt + 1))
  }
  return null
}

/** SAN without check/mate/annotation marks, so "O-O+" and "O-O" compare equal. */
const sanKey = (san: string) => san.replace(/[+#!?]+$/g, '')

export type NoveltyKind = 'novelty' | 'rare'

export interface NoveltyCandidate {
  uci: string
  san: string
  /** White-POV centipawns (chessdb.cn). */
  score_cp: number
  /** How much worse than the engine's best move, from the mover's side (≥ 0). */
  loss_cp: number
  masters_games: number
  /** Share of the position's master games that chose this move, 0..1. */
  masters_share: number
  kind: NoveltyKind
}

export interface NoveltyOptions {
  /** Moves within this many centipawns of the best are "engine-approved". */
  maxLossCp?: number
  /**
   * Also require chessdb.cn's own top-class mark ("!"). In quiet openings its
   * scores cluster around 0.00, so the score alone would flag moves like h4.
   */
  requireMark?: boolean
  /** At most this share of master games → "rare". */
  rareShare?: number
  /** A move nobody played is a "novelty" only if masters reached the position this often. */
  minPositionGames?: number
}

/**
 * Engine-approved moves that masters rarely or never played: the surprise
 * weapons of a position, best evaluation first.
 */
export function findNovelties(
  cloud: CloudMove[],
  masters: MastersPosition,
  sideToMove: 'w' | 'b',
  options: NoveltyOptions = {},
): NoveltyCandidate[] {
  const maxLoss = options.maxLossCp ?? 30
  const requireMark = options.requireMark ?? true
  const rareShare = options.rareShare ?? 0.05
  const minGames = options.minPositionGames ?? 50
  if (!cloud.length) return []
  const pov = (cp: number) => (sideToMove === 'w' ? cp : -cp)
  const best = Math.max(...cloud.map((m) => pov(m.score_cp)))
  // Match by SAN: the explorer writes castling king-takes-rook (e1h1), chessdb.cn as e1g1.
  const bySan = new Map(masters.moves.map((m) => [sanKey(m.san), m]))
  const out: NoveltyCandidate[] = []
  for (const m of cloud) {
    const loss = best - pov(m.score_cp)
    if (loss > maxLoss) continue
    if (requireMark && !m.note.includes('!')) continue
    const games = bySan.get(sanKey(m.san))?.games ?? 0
    const share = masters.total ? games / masters.total : 0
    let kind: NoveltyKind | null = null
    if (games === 0 && masters.total >= minGames) kind = 'novelty'
    else if (games > 0 && share <= rareShare) kind = 'rare'
    if (!kind) continue
    out.push({ uci: m.uci, san: m.san, score_cp: m.score_cp, loss_cp: loss, masters_games: games, masters_share: Math.round(share * 10000) / 10000, kind })
  }
  return out.sort((a, b) => a.loss_cp - b.loss_cp || a.masters_games - b.masters_games)
}
