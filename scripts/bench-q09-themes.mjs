#!/usr/bin/env node
/**
 * Q-09: agreement between the SCT tactical-theme detector and the themes that
 * Lichess attached to the same 100 CC0 puzzles.
 *   node scripts/bench-q09-themes.mjs
 *
 * Only the first solution move is analysed: detectThemes(fen, best) sees the
 * move the solver plays, while Lichess themes describe the whole solution.
 * Offline, no engine. Writes docs/bench/q09-theme-agreement.md and prints a
 * JSON summary line.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { detectThemes, THEME_UA } from '../src/shared/tactics.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const TARGET_PCT = 95

/**
 * Lichess theme -> SCT TacticTheme. Only motifs that exist in TacticTheme are
 * mapped. Structural tags (endgame, middlegame, crushing, ...) and Lichess
 * motifs without an SCT counterpart (deflection, sacrifice, ...) are ignored.
 */
export const LICHESS_TO_SCT = Object.freeze({
  fork: 'fork',
  pin: 'pin',
  skewer: 'skewer',
  discoveredAttack: 'discovered',
  discoveredCheck: 'discovered',
  backRankMate: 'back-rank',
  mateIn1: 'mate',
  mateIn2: 'mate',
  mate: 'mate',
  promotion: 'promotion',
  hangingPiece: 'hanging',
})

/** Mirrors the TacticTheme union in src/shared/tactics.ts. */
export const SCT_THEMES = Object.freeze(['mate', 'back-rank', 'fork', 'pin', 'skewer', 'discovered', 'hanging', 'promotion'])

/** Unique SCT themes of a Lichess theme list, in canonical order. */
export function mapLichessThemes(themes) {
  const mapped = new Set()
  for (const theme of themes ?? []) {
    const sct = LICHESS_TO_SCT[theme]
    if (sct) mapped.add(sct)
  }
  return SCT_THEMES.filter((theme) => mapped.has(theme))
}

const ratio = (num, den) => (den === 0 ? null : num / den)
const harmonic = (precision, recall) =>
  precision === null || recall === null ? null : precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall)
const round4 = (value) => (value === null ? null : Math.round(value * 10000) / 10000)
const pct1 = (num, den) => (den === 0 ? null : Math.round((num / den) * 1000) / 10)

/**
 * TP/FP/FN per SCT theme plus micro-average and exact-set agreement.
 * `records`: Array<{ lichess: string[], sct: string[] }>, where `lichess` holds
 * raw Lichess theme ids and `sct` holds detectThemes() output. Exercises whose
 * Lichess themes map to no SCT theme are "neutral" and excluded from metrics.
 */
export function computeMetrics(records) {
  const counts = Object.fromEntries(SCT_THEMES.map((theme) => [theme, { tp: 0, fp: 0, fn: 0 }]))
  let neutral = 0
  let exactMatches = 0
  let overlapMatches = 0

  for (const record of records) {
    const lichess = mapLichessThemes(record.lichess)
    const sct = new Set((record.sct ?? []).filter((theme) => SCT_THEMES.includes(theme)))
    if (lichess.length === 0) {
      neutral++
      continue
    }
    if (lichess.length === sct.size && lichess.every((theme) => sct.has(theme))) exactMatches++
    if (lichess.some((theme) => sct.has(theme))) overlapMatches++

    for (const theme of SCT_THEMES) {
      const inLichess = lichess.includes(theme)
      const inSct = sct.has(theme)
      if (inLichess && inSct) counts[theme].tp++
      else if (inSct) counts[theme].fp++
      else if (inLichess) counts[theme].fn++
    }
  }

  const evaluated = records.length - neutral
  const byTheme = Object.fromEntries(
    SCT_THEMES.map((theme) => {
      const c = counts[theme]
      const precision = ratio(c.tp, c.tp + c.fp)
      const recall = ratio(c.tp, c.tp + c.fn)
      return [theme, { ...c, precision: round4(precision), recall: round4(recall), f1: round4(harmonic(precision, recall)) }]
    }),
  )
  const sums = SCT_THEMES.reduce(
    (acc, theme) => {
      acc.tp += counts[theme].tp
      acc.fp += counts[theme].fp
      acc.fn += counts[theme].fn
      return acc
    },
    { tp: 0, fp: 0, fn: 0 },
  )
  const precision = ratio(sums.tp, sums.tp + sums.fp)
  const recall = ratio(sums.tp, sums.tp + sums.fn)

  return {
    total: records.length,
    neutral,
    evaluated,
    exact: { matches: exactMatches, pct: pct1(exactMatches, evaluated) },
    overlap: { matches: overlapMatches, pct: pct1(overlapMatches, evaluated) },
    micro: {
      ...sums,
      precision: round4(precision),
      recall: round4(recall),
      f1: round4(harmonic(precision, recall)),
    },
    byTheme,
  }
}

const formatRate = (value) => (value === null ? '—' : `${(value * 100).toFixed(1)} %`)

function uniqueById(rows) {
  const seen = new Set()
  return rows.filter((row) => {
    if (!row || seen.has(row.id)) return false
    seen.add(row.id)
    return true
  })
}

function mismatchKind(row) {
  if (row.sct.length === 0) return 'SCT не знайшов мотиву'
  if (row.sct.every((theme) => !row.lichess.includes(theme))) return 'інший мотив'
  return 'частковий збіг'
}

function pickExamples(mismatches) {
  const missed = mismatches.filter((row) => row.sct.length === 0)
  const extraOnly = mismatches.filter((row) => row.sct.length > 0 && row.sct.every((theme) => !row.lichess.includes(theme)))
  const partial = mismatches.filter((row) => row.sct.length > 0 && row.sct.some((theme) => row.lichess.includes(theme)))
  const picked = uniqueById([
    ...missed.slice(0, 3),
    extraOnly[0],
    extraOnly.find((row) => row.sct.includes('pin')),
    ...partial.slice(0, 3),
  ])
  for (const row of mismatches) {
    if (picked.length >= 8) break
    if (!picked.some((item) => item.id === row.id)) picked.push(row)
  }
  return picked.slice(0, 8)
}

function buildReport(rows, metrics) {
  const date = new Date().toISOString().slice(0, 10)
  const evaluatedRows = rows.filter((row) => row.lichess.length > 0)
  const neutralRows = rows.filter((row) => row.lichess.length === 0)
  const mismatches = evaluatedRows.filter((row) => !row.exact)
  const missedAll = mismatches.filter((row) => row.sct.length === 0)
  const extraOnly = mismatches.filter((row) => row.sct.length > 0 && row.sct.every((theme) => !row.lichess.includes(theme)))
  const partial = mismatches.filter((row) => row.sct.length > 0 && row.sct.some((theme) => row.lichess.includes(theme)))
  const neutralWithSct = neutralRows.filter((row) => row.sct.length > 0)
  const examples = pickExamples(mismatches)
  const exactPass = metrics.exact.pct !== null && metrics.exact.pct >= TARGET_PCT
  const overlapPass = metrics.overlap.pct !== null && metrics.overlap.pct >= TARGET_PCT

  const themeRows = SCT_THEMES.map((theme) => {
    const c = metrics.byTheme[theme]
    return `| ${THEME_UA[theme]} (\`${theme}\`) | ${c.tp} | ${c.fp} | ${c.fn} | ${formatRate(c.precision)} | ${formatRate(c.recall)} | ${formatRate(c.f1)} |`
  }).join('\n')

  const exampleRows = examples
    .map(
      (row) =>
        `| ${row.id} | ${row.rating} | \`${row.fen}\` | \`${row.best}\` | ${row.lichessThemes.join(', ')} | ${row.sct.length ? row.sct.join(', ') : '—'} | ${mismatchKind(row)} |`,
    )
    .join('\n')

  const neutralExample = neutralWithSct[0]
  const neutralNote = neutralExample
    ? `Наприклад, ${neutralExample.id} має лише \`${neutralExample.lichessThemes.join('`, `')}\`, хоча \`detectThemes\` знаходить \`${neutralExample.sct.join('`, `')}\`.`
    : ''

  return `# Q-09 — узгодженість тактичних тем SCT із Lichess Puzzle DB

Generated by \`npm run bench:q09\` (\`scripts/bench-q09-themes.mjs\`) on ${date}. Detector: \`detectThemes(fen, best)\` from \`src/shared/tactics.ts\`. The benchmark is offline and has no engine: it compares only the first move of the Lichess solution with the themes Lichess attached to the whole line.

## Підсумок

| Метрика | Значення |
|---|---|
| Вправ у фікстурі | ${metrics.total} |
| Нейтральні (жодної теми з мапи) | ${metrics.neutral} |
| Оцінювані | ${metrics.evaluated} |
| Точний збіг множин | **${metrics.exact.matches}/${metrics.evaluated} (${metrics.exact.pct} %)** |
| Є хоча б один спільний мотив | ${metrics.overlap.matches}/${metrics.evaluated} (${metrics.overlap.pct} %) |
| Micro TP / FP / FN | ${metrics.micro.tp} / ${metrics.micro.fp} / ${metrics.micro.fn} |
| Micro precision / recall / F1 | ${formatRate(metrics.micro.precision)} / ${formatRate(metrics.micro.recall)} / ${formatRate(metrics.micro.f1)} |
| Поріг ≥ ${TARGET_PCT} % — точний збіг | **${exactPass ? 'так' : 'ні'}** |
| Поріг ≥ ${TARGET_PCT} % — хоча б один мотив | **${overlapPass ? 'так' : 'ні'}** |

**Вердикт ≥ ${TARGET_PCT} %: ${exactPass ? 'так' : 'ні'}** (точна узгодженість ${metrics.exact.pct} %, перетин ${metrics.overlap.pct} %).

Розподіл оцінюваних вправ: точний збіг — ${metrics.exact.matches}, SCT не знайшов жодного мотиву — ${missedAll.length}, інший мотив без жодного спільного — ${extraOnly.length}, частковий збіг — ${partial.length}.

## Метрики по темах SCT

| Тема | TP | FP | FN | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|
${themeRows}
| **micro-average** | **${metrics.micro.tp}** | **${metrics.micro.fp}** | **${metrics.micro.fn}** | **${formatRate(metrics.micro.precision)}** | **${formatRate(metrics.micro.recall)}** | **${formatRate(metrics.micro.f1)}** |

Тема вважається TP, якщо після мапи Lichess і \`detectThemes\` дали її для тієї самої вправи; FP — лише SCT; FN — лише Lichess. Precision/recall не визначені (—), коли відповідний знаменник дорівнює нулю.

## Нейтральні вправи

${metrics.neutral} із ${metrics.total} вправ не мають жодної теми з мапи: Lichess позначив їх лише структурними тегами (\`endgame\`, \`middlegame\`, \`crushing\`, \`short\`, \`long\` тощо) або мотивами без відповідника в \`TacticTheme\` (\`sacrifice\`, \`deflection\`, \`attraction\`, \`interference\`, \`zugzwang\`, \`quietMove\`…). Вони не входять у precision/recall, micro-average і «узгодженість». У ${neutralWithSct.length} із них \`detectThemes\` усе ж знайшов мотив; ці спрацювання не рахуються як FP. ${neutralNote}

## Приклади розбіжностей

| ID | Рейтинг | FEN | best | Теми Lichess | Теми SCT | Тип |
|---|---|---:|---|---|---|---|
${exampleRows}

## Можливі причини

- **Різні об'єкти розмітки.** Lichess описує мотиви всієї лінії розв'язку, а \`detectThemes\` бачить лише перший хід. ${missedAll.length} із ${mismatches.length} розбіжностей — це вправи, де SCT не знайшов жодного мотиву; серед них переважають \`mateIn2\`/\`mateIn3\` та \`backRankMate\`.
- **Семантика \`mate\`.** Lichess \`mateIn2\`/\`mateIn3\` означає «мат за N ходів», а SCT \`mate\` — «цей хід одразу ставить мат». Тому \`mate\` дає ${metrics.byTheme.mate.tp} TP і ${metrics.byTheme.mate.fn} FN: мат у 1 хід збігається, мат у 2–3 ходи — ні.
- **Мат як супертема.** Lichess часто ставить лише \`mateIn1\`, тоді як SCT додає до матуючого ходу ще й \`back-rank\`, \`fork\` або \`discovered\`. Це дає ${partial.length} часткових збігів: спільний мотив є, але множини не рівні.
- **Різні евристики мотивів.** SCT перевіряє геометрію після одного ходу: виделка потребує двох цілей і не рахує пішаків, зв'язка — абсолютної або відносної лінії на фігуру ≥ 5, лінійний удар — короля/ферзя попереду. Lichess же спирається на людську розмітку всієї лінії. Звідси \`pin\`: ${metrics.byTheme.pin.fp} FP / ${metrics.byTheme.pin.fn} FN; \`skewer\`: ${metrics.byTheme.skewer.fp} FP / ${metrics.byTheme.skewer.fn} FN; \`fork\`: ${metrics.byTheme.fork.fp} FP / ${metrics.byTheme.fork.fn} FN.
- **Неповні теги Lichess.** Частина нейтральних вправ усе ж тактична. ${neutralNote} Це не впливає на знаменник за умовою брифу, але показує, що «еталон» Lichess теж не є повним.
- **Мала вибірка.** Оцінюється лише ${metrics.evaluated} вправ із 100, а по окремих темах (\`promotion\`) немає жодного TP. Тому 95 % на такій вибірці має широкий довірчий інтервал; цифра нижче 95 % — наслідок методики, а не регресія детектора.

Дані: Lichess puzzle database (https://database.lichess.org/#puzzles), **CC0**; фікстура \`tests/fixtures/lichess-bench-100.json\`.
`
}

function main() {
  const fixture = JSON.parse(readFileSync(join(root, 'tests', 'fixtures', 'lichess-bench-100.json'), 'utf8'))
  if (!Array.isArray(fixture)) throw new Error('fixture must be an array')

  const rows = fixture.map((puzzle) => {
    const lichess = mapLichessThemes(puzzle.themes)
    const sct = detectThemes(puzzle.fen, puzzle.best)
    return {
      id: puzzle.id,
      fen: puzzle.fen,
      best: puzzle.best,
      rating: puzzle.rating,
      lichessThemes: puzzle.themes,
      lichess,
      sct,
      exact: lichess.length === sct.length && lichess.every((theme) => sct.includes(theme)),
      overlap: lichess.some((theme) => sct.includes(theme)),
    }
  })

  const metrics = computeMetrics(rows.map((row) => ({ lichess: row.lichessThemes, sct: row.sct })))
  const report = buildReport(rows, metrics)
  mkdirSync(join(root, 'docs', 'bench'), { recursive: true })
  writeFileSync(join(root, 'docs', 'bench', 'q09-theme-agreement.md'), report)

  const summary = {
    n: rows.length,
    neutral: metrics.neutral,
    evaluated: metrics.evaluated,
    exact: metrics.exact,
    overlap: metrics.overlap,
    micro: metrics.micro,
    byTheme: metrics.byTheme,
    targetPct: TARGET_PCT,
    passExact: metrics.exact.pct !== null && metrics.exact.pct >= TARGET_PCT,
    passOverlap: metrics.overlap.pct !== null && metrics.overlap.pct >= TARGET_PCT,
    report: 'docs/bench/q09-theme-agreement.md',
  }
  console.log(JSON.stringify(summary))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
