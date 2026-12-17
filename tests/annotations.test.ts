import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  EMPTY_ANNOTATIONS,
  annotationColor,
  arrowGeometry,
  isEmpty,
  squareCenter,
  toggleArrow,
  toggleHighlight,
} from '../src/app/lib/annotations.ts'

describe('Board annotations (right-click highlights / arrows)', () => {
  it('toggles a highlight on and off', () => {
    const on = toggleHighlight(EMPTY_ANNOTATIONS, 'e4', 'green')
    assert.deepEqual(on.highlights, [{ square: 'e4', color: 'green' }])
    assert.ok(isEmpty(toggleHighlight(on, 'e4', 'green')))
  })

  it('re-colours a highlight instead of removing it when the colour differs', () => {
    const red = toggleHighlight(toggleHighlight(EMPTY_ANNOTATIONS, 'e4', 'green'), 'e4', 'red')
    assert.deepEqual(red.highlights, [{ square: 'e4', color: 'red' }])
  })

  it('toggles an arrow on and off', () => {
    const on = toggleArrow(EMPTY_ANNOTATIONS, 'e2', 'e4', 'green')
    assert.deepEqual(on.arrows, [{ from: 'e2', to: 'e4', color: 'green' }])
    assert.ok(isEmpty(toggleArrow(on, 'e2', 'e4', 'green')))
  })

  it('keeps distinct annotations of different colours together', () => {
    let a = toggleArrow(EMPTY_ANNOTATIONS, 'e2', 'e4', annotationColor({}))
    a = toggleArrow(a, 'g1', 'f3', annotationColor({ shiftKey: true }))
    a = toggleHighlight(a, 'd5', annotationColor({ altKey: true }))
    assert.deepEqual(a.arrows.map((x) => x.color), ['green', 'red'])
    assert.deepEqual(a.highlights, [{ square: 'd5', color: 'blue' }])
  })

  it('a zero-length arrow becomes a highlight', () => {
    const a = toggleArrow(EMPTY_ANNOTATIONS, 'c3', 'c3', 'green')
    assert.equal(a.arrows.length, 0)
    assert.deepEqual(a.highlights, [{ square: 'c3', color: 'green' }])
  })

  it('maps squares to board coordinates for both orientations', () => {
    assert.deepEqual(squareCenter('a1', 'w'), { x: 50, y: 750 })
    assert.deepEqual(squareCenter('a1', 'b'), { x: 750, y: 50 })
    assert.deepEqual(squareCenter('h8', 'w'), { x: 750, y: 50 })
    const g = arrowGeometry('e2', 'e4', 'w')
    assert.equal(g.x1, 450)
    assert.equal(g.y1, 650)
    assert.equal(g.tipY, 450)
    assert.ok(g.y2 > g.tipY && g.y2 < g.y1)
  })
})
