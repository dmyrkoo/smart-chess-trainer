const pluralRules = new Intl.PluralRules('uk-UA')
const numberFormat = new Intl.NumberFormat('uk-UA')
const fixedFormats = [0, 1, 2].map(digits => new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: digits,
  maximumFractionDigits: digits,
}))

export function formatUkNumber(value: number, digits?: 0 | 1 | 2): string {
  return (digits === undefined ? numberFormat : fixedFormats[digits]).format(value)
}

export function formatUkPercent(percent: number, digits?: 0 | 1 | 2): string {
  return `${formatUkNumber(percent, digits)}\u00a0%`
}

export const gameForms = ['партія', 'партії', 'партій'] as const

export function pluralUk(count: number, forms: readonly [string, string, string]): string {
  const category = pluralRules.select(count)
  const noun = category === 'one' ? forms[0] : category === 'few' ? forms[1] : forms[2]
  return `${formatUkNumber(count)} ${noun}`
}
