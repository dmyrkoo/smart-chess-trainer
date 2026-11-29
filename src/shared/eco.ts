export interface EcoOpening {
  code: string
  name: string
}

// Longest-prefix-first ECO table (CC0 standard opening prefixes).
const ECO_LINES: Array<{ prefix: string; code: string; name: string }> = [
  { prefix: 'e4 e5 Nf3 Nc6 Bb5 a6', code: 'C70', name: 'Іспанська партія (захист Морфі)' },
  { prefix: 'e4 e5 Nf3 Nc6 Bb5', code: 'C60', name: 'Іспанська партія (Руй Лопес)' },
  { prefix: 'e4 e5 Nf3 Nc6 Bc4 Bc5', code: 'C50', name: 'Італійська партія (Джоко Піано)' },
  { prefix: 'e4 e5 Nf3 Nc6 Bc4 Nf6', code: 'C55', name: 'Захист двох коней' },
  { prefix: 'e4 e5 Nf3 Nc6 Bc4', code: 'C50', name: 'Італійська партія' },
  { prefix: 'e4 e5 Nf3 Nc6 d4', code: 'C44', name: 'Шотландська партія' },
  { prefix: 'e4 e5 Nf3 Nf6', code: 'C42', name: 'Російська партія (захист Петрова)' },
  { prefix: 'e4 e5 f4', code: 'C30', name: 'Королівський гамбіт' },
  { prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', code: 'B90', name: 'Сицилійський захист (варіант Найдорфа)' },
  { prefix: 'e4 c5 Nf3 Nc6', code: 'B30', name: 'Сицилійський захист' },
  { prefix: 'e4 c5', code: 'B20', name: 'Сицилійський захист' },
  { prefix: 'e4 e6 d4 d5', code: 'C00', name: 'Французький захист' },
  { prefix: 'e4 c6 d4 d5', code: 'B10', name: 'Захист Каро-Канн' },
  { prefix: 'e4 d5', code: 'B01', name: 'Скандинавський захист' },
  { prefix: 'e4 Nf6', code: 'B02', name: 'Захист Алехіна' },
  { prefix: 'e4 d6 d4 Nf6 Nc3 g6', code: 'B07', name: 'Захист Пірца-Уфімцева' },
  { prefix: 'd4 d5 c4 e6', code: 'D30', name: 'Відмовлений ферзевий гамбіт' },
  { prefix: 'd4 d5 c4 c6', code: 'D10', name: 'Словʼянський захист' },
  { prefix: 'd4 d5 c4', code: 'D06', name: 'Ферзевий гамбіт' },
  { prefix: 'd4 d5 Bf4', code: 'D00', name: 'Лондонська система' },
  { prefix: 'd4 Nf6 c4 g6 Nc3 Bg7', code: 'E60', name: 'Староіндійський захист' },
  { prefix: 'd4 Nf6 c4 e6 Nc3 Bb4', code: 'E20', name: 'Захист Німцовича' },
  { prefix: 'd4 Nf6 c4', code: 'A50', name: 'Індійський захист' },
  { prefix: 'c4', code: 'A10', name: 'Англійський початок' },
  { prefix: 'Nf3', code: 'A04', name: 'Дебют Реті' },
]

export function detectEcoOpening(sans: string[]): EcoOpening | null {
  if (!sans || sans.length === 0) return null
  const normalized = sans
    .slice(0, 12)
    .map((s) => s.replace(/[+#!?]+$/g, ''))
    .join(' ')
  for (const entry of ECO_LINES) {
    if (normalized === entry.prefix || normalized.startsWith(`${entry.prefix} `)) {
      return { code: entry.code, name: entry.name }
    }
  }
  return null
}
