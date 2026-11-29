// src/worker/routes/games.ts (рядки 28–47)
export async function analyzeGame(
  db: D1Database,
  gameId: string,
  evalMode: 'static' | 'live' = 'live',
): Promise<boolean> {
  try {
    const { results: moves } = await db.prepare(
      'SELECT id, half_move, san, uci, position_before_id, position_after_id FROM game_move WHERE game_id = ? ORDER BY half_move ASC',
    )
      .bind(gameId)
      .all<{
        id: string
        half_move: number
        san: string
        uci: string
        position_before_id: string
        position_after_id: string
      }>()

    if (!moves || moves.length === 0) return false
