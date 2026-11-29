// src/worker/routes/puzzles.ts (рядки 311–334)
  // Resolve puzzle -> game and enforce ownership / trainer access (D-01 IDOR fix).
  const puzzle = await resolvePuzzleOwner(c.env.DB, puzzleId)
  if (!puzzle) {
    return c.json({ error: 'Вправу не знайдено.', field: 'id', reason: 'not_found' }, 404)
  }

  if (!(await canAccessGame(c.env.DB, player, puzzle.ownerId))) {
    logDenial(c.env.DB, player.id, c.req.path, 'unauthorized_puzzle_attempt')
    return c.json({ error: 'Доступ заборонено.', field: 'id', reason: 'access_denied' }, 403)
  }

  // Validate UCI format + legality against the puzzle position (D-10).
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(answer)) {
    return c.json(
      { error: 'Відповідь має бути в форматі UCI (напр. e2e4).', field: 'answer', reason: 'invalid_uci_format' },
      400,
    )
  }
  if (!isLegalUci(puzzle.fen, answer)) {
    return c.json(
      { error: 'Цей хід неможливий у даній позиції.', field: 'answer', reason: 'illegal_move' },
      400,
    )
  }
