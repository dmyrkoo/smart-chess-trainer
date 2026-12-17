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

// Noun form only, for layouts that render the number separately.
export function pluralFormUk(count: number, forms: readonly [string, string, string]): string {
  const category = pluralRules.select(count)
  return category === 'one' ? forms[0] : category === 'few' ? forms[1] : forms[2]
}

export function pluralUk(count: number, forms: readonly [string, string, string]): string {
  return `${formatUkNumber(count)} ${pluralFormUk(count, forms)}`
}
