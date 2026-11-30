import sqlite3
import sys

path = sys.argv[1]
con = sqlite3.connect('file:' + path + '?mode=ro', uri=True)
cur = con.cursor()
tables = [r[0] for r in cur.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name"
)]
print('TABLES:', tables)
for t in ['users', 'game', 'game_move', 'position_eval', 'move_classification',
          'puzzle', 'puzzle_attempt', 'trainer_student', 'access_denial_log', 'analysis_job']:
    try:
        print(t, cur.execute('SELECT COUNT(*) FROM ' + t).fetchone()[0])
    except Exception as exc:
        print(t, 'ERR', exc)
print('puzzle origin:', cur.execute('SELECT origin, COUNT(*) FROM puzzle GROUP BY origin').fetchall())
print('puzzle source top:', cur.execute(
    'SELECT source_pgn_hash, COUNT(*) FROM puzzle GROUP BY source_pgn_hash ORDER BY 2 DESC LIMIT 5'
).fetchall())
print('due attempts:', cur.execute('SELECT COUNT(*) FROM puzzle_attempt WHERE next_review_at IS NOT NULL').fetchone()[0])
print('games by status:', cur.execute('SELECT status, COUNT(*) FROM game GROUP BY status').fetchall())
con.close()
