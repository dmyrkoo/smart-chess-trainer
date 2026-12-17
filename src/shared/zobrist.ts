/**
 * 64-bit Zobrist hashing of chess positions.
 *
 * Layout follows Polyglot: 768 piece-square keys, 4 castling keys, 8 en-passant
 * file keys and one side-to-move key (781 in total). The keys come from a fixed
 * splitmix32 seed rather than the Polyglot table, so the values are stable across
 * runs but not interchangeable with .bin opening books.
 *
 * Every key is two 32-bit halves, so hashing needs neither BigInt nor floats and
 * the result is a 16-character hex string (stored as TEXT in D1, which would
 * otherwise round 64-bit integers to JS numbers).
 */

const KEY_COUNT = 781
const CASTLE_OFFSET = 768
const EP_OFFSET = 772
const TURN_OFFSET = 780
const PIECES = 'pPnNbBrRqQkK'

const HI = new Uint32Array(KEY_COUNT)
const LO = new Uint32Array(KEY_COUNT)

{
  let state = 0x5c7c4e55 // fixed seed: "SCT" keys must never change once data is stored
  const next = () => {
    state = (state + 0x9e3779b9) | 0
    let z = state
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b)
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35)
    return (z ^ (z >>> 16)) >>> 0
  }
  for (let i = 0; i < KEY_COUNT; i++) {
    HI[i] = next()
    LO[i] = next()
  }
}

const hex8 = (n: number) => (n >>> 0).toString(16).padStart(8, '0')

/**
 * Zobrist key of a FEN (only the first four fields matter). En passant is
 * hashed only when a pawn of the side to move can actually capture, as in
 * Polyglot, so transpositions with a "dead" ep square share one key.
 */
export function zobrist64(fen: string): string {
  const [placement = '', turn = 'w', castling = '-', ep = '-'] = fen.trim().split(/\s+/)
  let hi = 0
  let lo = 0
  const board: string[] = new Array(64).fill('')

  const ranks = placement.split('/')
  for (let r = 0; r < 8; r++) {
    let file = 0
    for (const ch of ranks[r] ?? '') {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch)
        continue
      }
      const kind = PIECES.indexOf(ch)
      if (kind < 0 || file > 7) continue
      const rank = 7 - r // 0 = rank 1
      const square = rank * 8 + file
      board[square] = ch
      const idx = kind * 64 + square
      hi ^= HI[idx]
      lo ^= LO[idx]
      file++
    }
  }

  ;['K', 'Q', 'k', 'q'].forEach((flag, i) => {
    if (castling.includes(flag)) {
      hi ^= HI[CASTLE_OFFSET + i]
      lo ^= LO[CASTLE_OFFSET + i]
    }
  })

  if (/^[a-h][36]$/.test(ep)) {
    const file = ep.charCodeAt(0) - 97
    // The capturing pawn stands on rank 5 (white to move) or rank 4 (black to move).
    const rank = turn === 'w' ? 4 : 3
    const pawn = turn === 'w' ? 'P' : 'p'
    const capturable =
      (file > 0 && board[rank * 8 + file - 1] === pawn) ||
      (file < 7 && board[rank * 8 + file + 1] === pawn)
    if (capturable) {
      hi ^= HI[EP_OFFSET + file]
      lo ^= LO[EP_OFFSET + file]
    }
  }

  if (turn === 'w') {
    hi ^= HI[TURN_OFFSET]
    lo ^= LO[TURN_OFFSET]
  }

  return hex8(hi) + hex8(lo)
}
