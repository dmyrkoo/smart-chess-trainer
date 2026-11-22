-- Smart Chess Trainer (SCT) — Demo Seed Data (FR-01..FR-15, UC-01..UC-08)
-- Usage: Execute in D1 or SQLite database

-- 1. Users (Student, Trainer, Admin)
INSERT OR IGNORE INTO users (id, name, role, token_hash, sub, expires_at, created_at)
VALUES
  ('usr-student-01', 'Олександр Коваль (Учень)', 'player', 'hash_student_01', 'sub-student-01', 1900000000000, 1700000000000),
  ('usr-trainer-01', 'Михайло Васильович (Тренер)', 'trainer', 'hash_trainer_01', 'sub-trainer-01', 1900000000000, 1700000000000),
  ('usr-admin-01', 'Адміністратор Системи', 'admin', 'hash_admin_01', 'sub-admin-01', 1900000000000, 1700000000000);

-- 2. Trainer-Student active link (UC-07, FR-14)
INSERT OR IGNORE INTO trainer_student (trainer_id, student_id, assigned_at, expires_at)
VALUES
  ('usr-trainer-01', 'usr-student-01', 1700000000000, 1900000000000);

-- 3. Game (UC-01, FR-01/08)
INSERT OR IGNORE INTO game (id, owner_id, pgn, owner_color, status, move_count, pgn_hash, created_at)
VALUES
  ('game-demo-01', 'usr-student-01', '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#', 'b', 'complete', 7, 'pgnhash_scholars_mate', 1700001000000);

-- 4. Position Evals (UC-03, FR-05/06)
INSERT OR IGNORE INTO position_eval (position_id, fen_norm, zobrist_hash, eval_cp, best_move, depth, status, evaluated_at)
VALUES
  ('pos-0', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', 123456, 15, 'e2e4', 1, 'evaluated', 1700001001000),
  ('pos-1', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -', 234567, 10, 'e7e5', 1, 'evaluated', 1700001002000),
  ('pos-2', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -', 345678, 12, 'g1f3', 1, 'evaluated', 1700001003000),
  ('pos-3', 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq -', 456789, 10, 'g8f6', 1, 'evaluated', 1700001004000),
  ('pos-4', 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq -', 567890, 15, 'd1h5', 1, 'evaluated', 1700001005000),
  ('pos-5', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq -', 678901, 150, 'g7g6', 1, 'evaluated', 1700001006000),
  ('pos-6', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq -', 789012, 10000, 'h5f7', 1, 'evaluated', 1700001007000);

-- 5. Game Moves (UC-01, FR-04)
INSERT OR IGNORE INTO game_move (id, game_id, half_move, san, uci, position_before_id, position_after_id, created_at)
VALUES
  ('gm-1', 'game-demo-01', 1, 'e4', 'e2e4', 'pos-0', 'pos-1', 1700001010000),
  ('gm-2', 'game-demo-01', 2, 'e5', 'e7e5', 'pos-1', 'pos-2', 1700001020000),
  ('gm-3', 'game-demo-01', 3, 'Bc4', 'f1c4', 'pos-2', 'pos-3', 1700001030000),
  ('gm-4', 'game-demo-01', 4, 'Nc6', 'b8c6', 'pos-3', 'pos-4', 1700001040000),
  ('gm-5', 'game-demo-01', 5, 'Qh5', 'd1h5', 'pos-4', 'pos-5', 1700001050000),
  ('gm-6', 'game-demo-01', 6, 'Nf6', 'g8f6', 'pos-5', 'pos-6', 1700001060000);

-- 6. Move Classifications (UC-03, FR-09)
INSERT OR IGNORE INTO move_classification (id, game_move_id, category, eval_loss, created_at)
VALUES
  ('mc-1', 'gm-1', 'book', 0, 1700001010000),
  ('mc-2', 'gm-2', 'book', 0, 1700001020000),
  ('mc-3', 'gm-3', 'book', 0, 1700001030000),
  ('mc-4', 'gm-4', 'book', 0, 1700001040000),
  ('mc-5', 'gm-5', 'book', 0, 1700001050000),
  ('mc-6', 'gm-6', 'blunder', 9850, 1700001060000);

-- 7. Puzzles (UC-04, FR-09)
INSERT OR IGNORE INTO puzzle (id, classification_id, fen, correct_move, difficulty, created_at)
VALUES
  ('puz-demo-01', 'mc-6', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq -', 'g7g6', 1, 1700001070000);

-- 8. Puzzle Attempts (UC-05/06, FR-11/12)
INSERT OR IGNORE INTO puzzle_attempt (id, puzzle_id, user_id, answer, is_correct, next_review_at, attempt_at)
VALUES
  ('pa-demo-01', 'puz-demo-01', 'usr-student-01', 'g7g6', 1, 1700087400000, 1700001080000);
