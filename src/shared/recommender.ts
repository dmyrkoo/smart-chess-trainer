/**
 * Content-based recommender (lecture terms): the user profile and every item
 * live in one feature space — 8 tactical motifs + 3 game phases. The profile is
 * built from implicit feedback (the player's own classified errors), items are
 * described by their content (puzzle theme, phase, difficulty). Ranking is
 * cosine similarity × difficulty fit × novelty, re-ranked with MMR for
 * diversity. Offline quality: intra-list diversity, coverage and a temporal
 * hit rate (profile from earlier games → themes of later errors).
 */
import type { GamePhase } from './mistake-stats.ts'
import { THEME_PRIORITY, THEME_UA, type TacticTheme } from './tactics.ts'

export const PHASES: GamePhase[] = ['opening', 'middlegame', 'endgame']
export const DIMS: Array<TacticTheme | GamePhase> = [...THEME_PRIORITY, ...PHASES]

const PHASE_UA: Record<GamePhase, string> = { opening: 'Дебют', middlegame: 'Мітельшпіль', endgame: 'Ендшпіль' }
export const DIM_UA: Record<TacticTheme | GamePhase, string> = { ...THEME_UA, ...PHASE_UA } as Record<TacticTheme | GamePhase, string>

export type Vector = number[]

const SEVERITY: Record<string, number> = { blunder: 3, mistake: 2, inaccuracy: 1 }
/** Allowing a motif is a weakness too, but the direct training target is the motif you missed. */
const ALLOWED_WEIGHT = 0.7
/** Phase dimensions count less than motifs: they say where, motifs say what. */
const PHASE_WEIGHT = 0.5

/** One own error, as the profile sees it. */
export interface ProfileError {
  category: string
  phase: GamePhase
  missed_theme?: string | null
  allowed_theme?: string | null
  /** Game date (ms) for the temporal split. */
  played_at?: number
}

const dimIndex = new Map(DIMS.map((d, i) => [d, i]))
const zeros = (): Vector => DIMS.map(() => 0)

export function norm(v: Vector): number {
  return Math.sqrt(v.reduce((s, x) => s + x * x, 0))
}

export function cosine(a: Vector, b: Vector): number {
  const na = norm(a)
  const nb = norm(b)
  if (!na || !nb) return 0
  return a.reduce((s, x, i) => s + x * b[i], 0) / (na * nb)
}

/** User profile: severity-weighted motifs (missed > allowed) and phases of the errors. */
export function userVector(errors: ProfileError[]): Vector {
  const v = zeros()
  for (const e of errors) {
    const w = SEVERITY[e.category] ?? 0
    if (!w) continue
    const missed = dimIndex.get(e.missed_theme as TacticTheme)
    const allowed = dimIndex.get(e.allowed_theme as TacticTheme)
    if (missed !== undefined) v[missed] += w
    if (allowed !== undefined) v[allowed] += w * ALLOWED_WEIGHT
    v[dimIndex.get(e.phase)!] += w * PHASE_WEIGHT
  }
  return v
}

/** The profile as named, normalised weights (largest = 1), strongest first. */
export function describeProfile(v: Vector): Array<{ dim: TacticTheme | GamePhase; label: string; weight: number }> {
  const max = Math.max(0, ...v)
  if (!max) return []
  return DIMS.map((dim, i) => ({ dim, label: DIM_UA[dim], weight: Math.round((v[i] / max) * 100) / 100 }))
    .filter((d) => d.weight > 0)
    .sort((a, b) => b.weight - a.weight)
}

/** An item to recommend: a puzzle (from games or books) or a study position. */
export interface RecItem {
  id: string
  kind: 'puzzle' | 'study'
  title: string
  theme: string | null
  phase: GamePhase
  /** 1 (easy) … 4 (hard). */
  difficulty: number
  /** 0 = never tried, 1 = solved before, -1 = failed before. */
  history?: 0 | 1 | -1
  /** Due for spaced repetition now. */
  due?: boolean
}

export function itemVector(item: RecItem): Vector {
  const v = zeros()
  const t = dimIndex.get(item.theme as TacticTheme)
  if (t !== undefined) v[t] = 1
  v[dimIndex.get(item.phase)!] = PHASE_WEIGHT
  return v
}

/** Phase of a puzzle position from material: few pieces → endgame, near-full board → opening. */
export function phaseOfFen(fen: string): GamePhase {
  const board = fen.split(' ')[0] ?? ''
  const pieces = (board.match(/[qrbnQRBN]/g) || []).length
  const all = (board.match(/[pnbrqkPNBRQK]/g) || []).length
  if (pieces <= 6) return 'endgame'
  return all >= 28 ? 'opening' : 'middlegame'
}

export interface RankedItem {
  item: RecItem
  score: number
  similarity: number
  /** Why: the profile dimensions this item matches. */
  reasons: string[]
}

/** Target difficulty from the share of puzzles solved so far (default: middle). */
export function targetDifficulty(solved: number, failed: number): number {
  const n = solved + failed
  if (n < 5) return 2
  const rate = solved / n
  return rate > 0.8 ? 4 : rate > 0.6 ? 3 : rate > 0.4 ? 2 : 1
}

const fit = (difficulty: number, target: number) => Math.max(0.4, 1 - 0.15 * Math.abs(difficulty - target))
/** Novelty: unseen items first, failed ones come back, solved ones rarely. */
const novelty = (item: RecItem) => (item.history === 1 && !item.due ? 0.3 : item.history === -1 ? 1.1 : 1)

/**
 * Ranks items for a profile and picks `k` with Maximal Marginal Relevance:
 * each step takes the item maximising λ·relevance − (1−λ)·(max similarity to
 * the items already picked), so the list does not become ten forks in a row.
 */
export function recommend(
  profile: Vector,
  items: RecItem[],
  options: { k?: number; lambda?: number; targetDifficulty?: number } = {},
): RankedItem[] {
  const k = options.k ?? 10
  const lambda = options.lambda ?? 0.5
  const target = options.targetDifficulty ?? 2
  const scored = items.map((item) => {
    const iv = itemVector(item)
    const similarity = cosine(profile, iv)
    const reasons = DIMS.filter((_d, i) => iv[i] > 0 && profile[i] > 0).map((d) => DIM_UA[d])
    return { item, iv, similarity, reasons, score: similarity * fit(item.difficulty, target) * novelty(item) }
  })
  const picked: typeof scored = []
  const pool = scored.filter((s) => s.score > 0)
  while (picked.length < k && pool.length) {
    let best = 0
    let bestValue = -Infinity
    pool.forEach((s, i) => {
      const redundancy = picked.length ? Math.max(...picked.map((p) => cosine(p.iv, s.iv))) : 0
      const value = lambda * s.score - (1 - lambda) * redundancy
      if (value > bestValue) {
        bestValue = value
        best = i
      }
    })
    picked.push(pool.splice(best, 1)[0])
  }
  return picked.map(({ item, score, similarity, reasons }) => ({
    item,
    score: Math.round(score * 1000) / 1000,
    similarity: Math.round(similarity * 1000) / 1000,
    reasons,
  }))
}

// ── Offline evaluation (lecture: validation without A/B) ─────────

/** 1 − mean pairwise cosine of the recommended items (0 = all alike). */
export function intraListDiversity(recs: RankedItem[]): number {
  if (recs.length < 2) return 0
  const vs = recs.map((r) => itemVector(r.item))
  let sum = 0
  let pairs = 0
  for (let i = 0; i < vs.length; i++) {
    for (let j = i + 1; j < vs.length; j++) {
      sum += cosine(vs[i], vs[j])
      pairs++
    }
  }
  return Math.round((1 - sum / pairs) * 1000) / 1000
}

/** Share of the catalogue's themes that appear in the recommendations. */
export function themeCoverage(recs: RankedItem[], items: RecItem[]): number {
  const catalogue = new Set(items.map((i) => i.theme).filter((t) => t && dimIndex.has(t as TacticTheme)))
  if (!catalogue.size) return 0
  const shown = new Set(recs.map((r) => r.item.theme).filter((t) => catalogue.has(t)))
  return Math.round((shown.size / catalogue.size) * 1000) / 1000
}

/** The k strongest motif dimensions of a profile. */
export function topThemes(v: Vector, k: number): TacticTheme[] {
  return THEME_PRIORITY.map((t) => ({ t, w: v[dimIndex.get(t)!] }))
    .filter((x) => x.w > 0)
    .sort((a, b) => b.w - a.w)
    .slice(0, k)
    .map((x) => x.t)
}

/**
 * Temporal hold-out: the profile is built from the earlier half of the errors
 * (by game date), its top-k motifs are the "recommendation", and hit@k is the
 * share of themed errors in the later half whose motif was predicted. The
 * baseline is a random choice of k motifs (k / number of motifs).
 */
export function temporalHitRate(errors: ProfileError[], k = 3): { hit_rate: number; baseline: number; train: number; test: number } | null {
  const dated = errors.filter((e) => typeof e.played_at === 'number').sort((a, b) => a.played_at! - b.played_at!)
  if (dated.length < 10) return null
  const cut = Math.floor(dated.length / 2)
  const train = dated.slice(0, cut)
  const test = dated.slice(cut)
  const predicted = new Set(topThemes(userVector(train), k))
  let hits = 0
  let themed = 0
  for (const e of test) {
    for (const t of [e.missed_theme, e.allowed_theme]) {
      if (!t || !dimIndex.has(t as TacticTheme) || !(THEME_PRIORITY as string[]).includes(t)) continue
      themed++
      if (predicted.has(t as TacticTheme)) hits++
    }
  }
  if (!themed) return null
  return {
    hit_rate: Math.round((hits / themed) * 1000) / 1000,
    baseline: Math.round((k / THEME_PRIORITY.length) * 1000) / 1000,
    train: train.length,
    test: test.length,
  }
}
