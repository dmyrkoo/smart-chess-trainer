import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatUkNumber, formatUkPercent, gameForms, pluralFormUk, pluralUk } from './format-uk.ts'

test('Ukrainian day counts include the exceptions for 11–14', () => {
  const days = ['день', 'дні', 'днів']
  for (const [n, noun] of [
    [0, 'днів'], [1, 'день'], [3, 'дні'], [5, 'днів'],
    [11, 'днів'], [12, 'днів'], [13, 'днів'], [14, 'днів'],
    [21, 'день'], [24, 'дні'], [25, 'днів'], [111, 'днів'],
  ]) {
    assert.equal(pluralUk(n, days), `${n} ${noun}`)
  }
  assert.equal(pluralUk(101, gameForms), '101 партія')
  assert.equal(pluralUk(22, gameForms), '22 партії')
})

test('Ukrainian metrics preserve precision and keep the percent sign with its number', () => {
  assert.equal(formatUkNumber(0.5, 2), '0,50')
  assert.equal(formatUkNumber(-1.25), '-1,25')
  assert.equal(formatUkPercent(42.5, 1), '42,5\u00a0%')
  assert.equal(formatUkPercent(42.5, 0), '43\u00a0%')
  assert.equal(formatUkPercent(0), '0\u00a0%')
})

test('noun-only plural form matches pluralUk for mistake counters', () => {
  const forms = ['зівок', 'зівки', 'зівків']
  assert.deepEqual([0, 1, 2, 5, 11, 21].map((n) => pluralFormUk(n, forms)),
    ['зівків', 'зівок', 'зівки', 'зівків', 'зівків', 'зівок'])
})
