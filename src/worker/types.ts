import type { UserRole } from '../shared/sct-types.ts'

export type Env = {
  ASSETS: Fetcher
  DB: D1Database
  REALTIME?: DurableObjectNamespace
  FREEBUFF_CLIENT_ID?: string
  FREEBUFF_ISSUER?: string
  APP_ORIGIN: string
  /**
   * 'static' (tests): synchronous minimax, no network.
   * 'live' (default): Syzygy tablebase -> Lichess Cloud -> chessdb.cn -> Stockfish HTTP -> minimax.
   * 'wasm' (opt-in, dev): in-Worker Stockfish WASM -> minimax; needs a SCT_WASM_ENGINE=1 build.
   */
  EVAL_MODE?: 'static' | 'live' | 'wasm'
  /** Optional Stockfish HTTP/UCI service endpoint for live evaluation fallback. */
  STOCKFISH_URL?: string
}

export type Player = {
  id: string
  name: string
  role: UserRole
  sub: string | null
}

export type Context = {
  Bindings: Env
  Variables: { player: Player }
}

export async function hash(value: string): Promise<string> {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('')
}

export function logDenial(
  db: D1Database,
  userId: string | null,
  resource: string,
  reason: string,
) {
  db.prepare(
    'INSERT INTO access_denial_log (id, user_id, resource, reason, attempted_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), userId, resource, reason, Date.now())
    .run()
    .catch(() => { })
}

export async function canAccessStudent(
  db: D1Database,
  actor: Player,
  studentId: string,
): Promise<boolean> {
  if (actor.id === studentId || actor.role === 'admin') return true
  if (actor.role !== 'trainer') return false
  const now = Date.now()
  const link = await db.prepare(
    "SELECT 1 FROM trainer_student WHERE trainer_id = ? AND student_id = ? AND status = 'active' AND assigned_at <= ? AND expires_at > ?",
  )
    .bind(actor.id, studentId, now, now)
    .first()
  return !!link
}

export async function canAccessGame(
  db: D1Database,
  actor: Player,
  gameOwnerId: string,
): Promise<boolean> {
  if (actor.id === gameOwnerId || actor.role === 'admin') return true
  return canAccessStudent(db, actor, gameOwnerId)
}

export function normalizeFen(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

export function zobristHash(fenNorm: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < fenNorm.length; i++) {
    h ^= fenNorm.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h | 0
}

export async function batchAll(
  db: D1Database,
  stmts: D1PreparedStatement[],
): Promise<void> {
  const chunkSize = 100
  for (let i = 0; i < stmts.length; i += chunkSize) {
    await db.batch(stmts.slice(i, i + chunkSize))
  }
}
