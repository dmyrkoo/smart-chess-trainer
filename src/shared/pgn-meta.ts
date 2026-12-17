import type { Chess } from 'chess.js'

// ── Clocks and time trouble ───────────────────────────────────────

/** "[%clk 0:03:01.3]" → 181300 ms; null when the comment has no clock. */
export function parseClock(comment: string | undefined | null): number | null {
  const m = comment?.match(/\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/)
  if (!m) return null
  return Math.round(((Number(m[1]) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000)
}

/**
 * Remaining clock after every half-move of a loaded game (Lichess and
 * chess.com both write `[%clk]` comments). Comments are keyed by the FEN after
 * the move, which chess.js reports for each history entry.
 */
export function clocksFromGame(chess: Chess): Array<number | null> {
  const byFen = new Map(chess.getComments().map((c) => [c.fen, c.comment]))
  return chess.history({ verbose: true }).map((m) => parseClock(byFen.get(m.after)))
}

/** `[TimeControl "180+2"]` → base time in ms; null for daily/correspondence or missing tags. */
export function timeControlBaseMs(pgn: string): number | null {
  const tc = pgn.match(/\[TimeControl\s+"(\d+)(?:\+\d+)?"\]/)
  return tc ? Number(tc[1]) * 1000 : null
}

/** Time trouble: less than 15% of the base time left, but at least 10 s and at most 30 s. */
export function timeTroubleThresholdMs(baseMs: number | null): number {
  if (!baseMs) return 30_000
  return Math.min(30_000, Math.max(10_000, Math.round(baseMs * 0.15)))
}

export function isTimeTrouble(clockMs: number | null | undefined, baseMs: number | null | undefined): boolean {
  return typeof clockMs === 'number' && clockMs < timeTroubleThresholdMs(baseMs ?? null)
}

// ── ECO from PGN tags ─────────────────────────────────────────────

/** `[ECO "B12"]` (chess.com, Lichess with opening=true); null when missing or "?". */
export function ecoFromPgn(pgn: string): string | null {
  const m = pgn.match(/\[ECO\s+"([A-Ea-e]\d\d)"\]/)
  return m ? m[1].toUpperCase() : null
}

/** Standard ECO code ranges → Ukrainian opening family names. */
const ECO_FAMILIES: Array<[string, string, string]> = [
  ['A00', 'A00', 'Нерегулярний дебют'],
  ['A01', 'A01', 'Дебют Ларсена'],
  ['A02', 'A03', 'Дебют Берда'],
  ['A04', 'A09', 'Дебют Реті'],
  ['A10', 'A39', 'Англійський початок'],
  ['A40', 'A44', 'Дебют ферзевого пішака'],
  ['A45', 'A50', 'Індійський захист'],
  ['A51', 'A52', 'Будапештський гамбіт'],
  ['A53', 'A55', 'Староіндійський захист (Яновського)'],
  ['A56', 'A79', 'Захист Бенуні'],
  ['A80', 'A99', 'Голландський захист'],
  ['B00', 'B00', 'Нерегулярна відповідь на 1.e4'],
  ['B01', 'B01', 'Скандинавський захист'],
  ['B02', 'B05', 'Захист Алехіна'],
  ['B06', 'B06', 'Сучасний захист'],
  ['B07', 'B09', 'Захист Пірца-Уфімцева'],
  ['B10', 'B19', 'Захист Каро-Канн'],
  ['B20', 'B99', 'Сицилійський захист'],
  ['C00', 'C19', 'Французький захист'],
  ['C20', 'C22', 'Дебют королівського пішака'],
  ['C23', 'C24', 'Дебют слона'],
  ['C25', 'C29', 'Віденська партія'],
  ['C30', 'C39', 'Королівський гамбіт'],
  ['C40', 'C40', 'Дебют королівського коня'],
  ['C41', 'C41', 'Захист Філідора'],
  ['C42', 'C43', 'Російська партія (захист Петрова)'],
  ['C44', 'C45', 'Шотландська партія'],
  ['C46', 'C49', 'Партія трьох і чотирьох коней'],
  ['C50', 'C54', 'Італійська партія'],
  ['C55', 'C59', 'Захист двох коней'],
  ['C60', 'C99', 'Іспанська партія'],
  ['D00', 'D05', 'Дебют ферзевого пішака'],
  ['D06', 'D06', 'Ферзевий гамбіт'],
  ['D07', 'D09', 'Захист Чигоріна / контргамбіт Альбіна'],
  ['D10', 'D19', 'Словʼянський захист'],
  ['D20', 'D29', 'Прийнятий ферзевий гамбіт'],
  ['D30', 'D42', 'Відмовлений ферзевий гамбіт'],
  ['D43', 'D49', 'Напівсловʼянський захист'],
  ['D50', 'D69', 'Відмовлений ферзевий гамбіт'],
  ['D70', 'D99', 'Захист Грюнфельда'],
  ['E00', 'E09', 'Каталонський початок'],
  ['E10', 'E11', 'Індійський захист'],
  ['E12', 'E19', 'Новоіндійський захист'],
  ['E20', 'E59', 'Захист Німцовича'],
  ['E60', 'E99', 'Староіндійський захист'],
]

/** Opening family of an ECO code: a range label like "B10–B19" and its Ukrainian name. */
export function ecoFamily(code: string): { eco: string; name: string } | null {
  for (const [from, to, name] of ECO_FAMILIES) {
    if (code >= from && code <= to) return { eco: from === to ? from : `${from}–${to}`, name }
  }
  return null
}
