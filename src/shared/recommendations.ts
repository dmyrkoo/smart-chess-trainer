import type { ErrorCounts, GamePhase, MistakeStats } from './mistake-stats.ts'
import { THEME_UA, type TacticTheme } from './tactics.ts'

/** A classic endgame position to study with the tablebase-backed FEN analysis. */
export interface EndgameStudy {
  id: string
  title: string
  goal: string
  fen: string
  /** Main motif, so the recommender can match studies to the profile. */
  theme: string | null
}

/**
 * Core endgame positions (≤ 7 pieces, so the Syzygy tables give an exact
 * answer and the best move). Results were checked against tablebase.lichess.org.
 */
export const ENDGAME_STUDIES: EndgameStudy[] = [
  { id: 'kqk', title: 'Ферзь проти короля', goal: 'Білі ставлять мат: відтісніть короля до краю.', fen: '8/8/8/4k3/8/8/8/K6Q w - - 0 1', theme: 'mate' },
  { id: 'krk', title: 'Тура проти короля', goal: 'Білі ставлять мат «коробкою» тури і короля.', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', theme: 'mate' },
  { id: 'kpk-win', title: 'Король попереду пішака', goal: 'Білі виграють: король на шостій горизонталі веде пішака.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', theme: 'promotion' },
  { id: 'kpk-draw', title: 'Опозиція в захисті', goal: 'Чорні тримають нічию, займаючи опозицію.', fen: '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', theme: null },
  { id: 'lucena', title: 'Позиція Лусени', goal: 'Білі виграють, будуючи «міст» турою.', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', theme: 'promotion' },
  { id: 'philidor', title: 'Позиція Філідора', goal: 'Чорні тримають нічию турою на шостій, а потім шахами ззаду.', fen: '4k3/7R/r7/3PK3/8/8/8/8 b - - 0 1', theme: null },
]

export type RecommendationKind = 'time' | 'theme' | 'endgame' | 'opening' | 'tactics'

export interface Recommendation {
  kind: RecommendationKind
  title: string
  text: string
  /** Share of the player's errors this recommendation addresses, 0..1. */
  share: number
  /** Opening with the most errors (for 'opening'). */
  opening?: { eco: string; name: string }
  /** Most frequent tactical motif (for 'theme'). */
  theme?: TacticTheme
}

const errors = (c: ErrorCounts) => c.blunder + c.mistake + c.inaccuracy
const percent = (x: number) => `${Math.round(x * 100)}%`

/** A phase is a focus when it holds at least 2 errors and a quarter of all errors. */
const FOCUS_MIN_ERRORS = 2
const FOCUS_MIN_SHARE = 0.25
/** Time trouble is a focus with at least 5 clocked errors, 30% of them in time trouble. */
const TIME_MIN_CLOCKED = 5
const TIME_MIN_SHARE = 0.3
/** A motif is a focus with at least 3 errors and 10% of all errors. */
const THEME_MIN_ERRORS = 3
const THEME_MIN_SHARE = 0.1

/**
 * Turns the mistakes dashboard into "what to train next": endgame studies,
 * the weakest opening for the repertoire, or tactics puzzles — strongest
 * signal first. Empty when the player has no analysed errors yet.
 */
export function buildRecommendations(stats: MistakeStats): Recommendation[] {
  const total = errors(stats.totals)
  if (total === 0) return []
  const share = (phase: GamePhase) => errors(stats.by_phase[phase]) / total
  const isFocus = (phase: GamePhase) =>
    errors(stats.by_phase[phase]) >= FOCUS_MIN_ERRORS && share(phase) >= FOCUS_MIN_SHARE

  const out: Recommendation[] = []

  // Time trouble: enough clocked errors and a large share made with little time left.
  const clocked = stats.clocked_errors ?? 0
  const inTrouble = stats.time_trouble ? errors(stats.time_trouble) : 0
  if (clocked >= TIME_MIN_CLOCKED && inTrouble / clocked >= TIME_MIN_SHARE) {
    out.push({
      kind: 'time',
      title: 'Керування часом',
      text: `${percent(inTrouble / clocked)} помилок (${inTrouble} з ${clocked}) зроблено в цейтноті. Витрачайте менше часу в дебюті й на очевидних ходах, а в ендшпіль заходьте із запасом.`,
      share: inTrouble / clocked,
    })
  }

  if (isFocus('endgame')) {
    out.push({
      kind: 'endgame',
      title: 'Потренуйте ендшпілі',
      text: `${percent(share('endgame'))} ваших помилок — в ендшпілі. Розберіть базові позиції: оцінка з таблиць Syzygy покаже точний результат і найкращий хід.`,
      share: share('endgame'),
    })
  }

  if (isFocus('opening')) {
    const worst = [...stats.by_opening]
      .filter((o) => errors(o) > 0 && o.eco !== '—')
      .sort((a, b) => errors(b) - errors(a))[0]
    out.push({
      kind: 'opening',
      title: 'Закріпіть дебют',
      text: worst
        ? `${percent(share('opening'))} помилок — у перших 10 ходах, найбільше в дебюті «${worst.name}». Додайте свої відповіді в репертуар і тренуйте їх.`
        : `${percent(share('opening'))} помилок — у перших 10 ходах. Додайте свої відповіді в репертуар і тренуйте їх.`,
      share: share('opening'),
      opening: worst ? { eco: worst.eco, name: worst.name } : undefined,
    })
  }

  // The most frequent motif, when it explains a noticeable share of the errors.
  const top = stats.by_theme?.[0]
  if (top && top.missed + top.allowed >= THEME_MIN_ERRORS && (top.missed + top.allowed) / total >= THEME_MIN_SHARE) {
    const name = THEME_UA[top.theme].toLowerCase()
    out.push({
      kind: 'theme',
      title: `Тема: ${THEME_UA[top.theme]}`,
      text: `Пропущено ${top.missed}, дозволено суперникові ${top.allowed} разів — ${name} найчастіший мотив ваших помилок. Розвʼязуйте вправи саме на цю тему.`,
      share: (top.missed + top.allowed) / total,
      theme: top.theme,
    })
  }

  const blunderShare = stats.totals.blunder / total
  if (isFocus('middlegame') || stats.totals.blunder >= 3 || out.length === 0) {
    out.push({
      kind: 'tactics',
      title: 'Тактика з власних помилок',
      text: stats.totals.blunder
        ? `Зівків: ${stats.totals.blunder} (${percent(blunderShare)} помилок). Вправи створено з ваших партій — розв'язуйте їх щодня.`
        : 'Розв’язуйте вправи з ваших партій щодня, щоб помилки не повторювалися.',
      share: Math.max(share('middlegame'), blunderShare),
    })
  }

  return out.sort((a, b) => b.share - a.share)
}
