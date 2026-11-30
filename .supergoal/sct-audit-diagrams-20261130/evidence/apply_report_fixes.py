# -*- coding: utf-8 -*-
"""Apply the confirmed factual fixes to the SCT explanatory note.

The script is intentionally conservative: it asserts the expected old text
before replacing a paragraph, preserves the first run's formatting, and only
touches the paragraphs/tables listed in docs/AUDIT_REPORT.md.
"""
from copy import deepcopy
from docx import Document
from docx.text.paragraph import Paragraph

PATH = r'docs/SCT_Пояснювальна_записка.docx'
d = Document(PATH)


def set_text(p, text):
    """Replace paragraph text while keeping the first run's character format."""
    if not p.runs:
        p.add_run(text)
        return
    first = p.runs[0]
    for r in list(p.runs)[1:]:
        r._element.getparent().remove(r._element)
    first.text = text


def replace(index, old_snippet, new_text):
    p = d.paragraphs[index]
    assert old_snippet in p.text, f'paragraph {index}: expected {old_snippet!r}, got {p.text[:120]!r}'
    set_text(p, new_text)
    print(f'OK paragraph {index}')


# --- 1. Task list: 9 -> 10 tables -----------------------------------------
replace(49, 'D1 (9 таблиць)', d.paragraphs[49].text.replace('D1 (9 таблиць)', 'D1 (10 таблиць)'))

# --- 2. Stack claims: remove unmeasured latency/ACID/overhead claims -------
replace(
    121,
    'Concurrent Mode',
    "— Клієнтська частина (Frontend): Використано бібліотеку React версії 19 [3] у поєднанні з надшвидким бандлером Vite [4] та строгою мовою TypeScript 5.9 [5]. React 19 використовує конкурентний рендеринг (concurrent rendering) для плавного оновлення інтерфейсу, а TypeScript 5.9 виконує строгу статичну перевірку типів і зменшує клас помилок, пов'язаних із некоректними типами в об'єктах шахових дерев. Для валідації ходів та перевірки правил використано бібліотеку chess.js [6].",
)
replace(
    122,
    'час відповіді API < 15 мс',
    "— Серверна частина (Backend): Застосовано концепцію Serverless Edge Computing на базі платформи Cloudflare Workers [7] та надлегкого високошвидкісного фреймворку Hono [8]. Обробка запитів на «краю» мережі (edge nodes) наближає API до користувача; конкретна латентність залежить від регіону, мережі та D1. Hono працює поверх стандартів Web Fetch API і не потребує окремого Node.js-сервера.",
)
replace(
    123,
    'повністю підтримує транзакційність (ACID)',
    "— База даних: Cloudflare D1 [9] — розподілена реляційна безсерверна SQL-база даних на базі рушія SQLite. D1 підтримує транзакційні batch-операції, індекси, зовнішні ключі та каскадні зв'язки; дані розміщуються в інфраструктурі Cloudflare поблизу виконання воркера, а фактична латентність залежить від регіону та запиту.",
)

# --- 3. Schema: 8 -> 10 tables and the actual table names -----------------
replace(127, '8 пов\'язаних таблиць', "Реляційна база даних системи розроблена з дотриманням третьої нормальної форми (3NF), що усуває надлишковість та запобігає аномаліям оновлення, додавання чи видалення інформації. Спроєктована схема складається з 10 пов'язаних таблиць:")

schema_rows = [
    "1) users — облікові записи користувачів (id, name, role ['player'|'trainer'|'admin'], token_hash UNIQUE, sub, expires_at, created_at); токен сесії зберігається як SHA-256-хеш, окремої таблиці sessions немає;",
    "2) trainer_student — зв'язок «тренер–учень» (trainer_id, student_id, assigned_at, expires_at) із складеним первинним ключем (trainer_id, student_id, assigned_at) та унікальним індексом на пару;",
    "3) game — імпортовані шахові партії (id, owner_id, pgn, owner_color, status, move_count, pgn_hash, created_at) з унікальністю (owner_id, pgn_hash);",
    "4) position_eval — кеш оцінених FEN-позицій (position_id, fen_norm UNIQUE, zobrist_hash, eval_cp, best_move, depth, source, status, evaluated_at); zobrist_hash — 32-бітний FNV-1a з індексом, не первинний ключ;",
    "5) game_move — історія ходів (id, game_id, half_move, san, uci, position_before_id, position_after_id, created_at); зовнішній ключ на game з ON DELETE CASCADE;",
    "6) move_classification — класифікація ходу (id, game_move_id UNIQUE, category, eval_loss, created_at); category належить до шести категорій якості;",
    "7) puzzle — тактичні вправи (id, classification_id UNIQUE, owner_id, origin ['analysis'|'book'], source_pgn_hash, title, theme, solution_line, fen, correct_move, difficulty, created_at);",
    "8) puzzle_attempt — спроби та стан повторення (id, puzzle_id, user_id, answer, is_correct, kind ['answer'|'rating'], next_review_at, attempt_at, algorithm, ease_factor, repetitions, interval_days);",
    "9) access_denial_log — журнал аудиту безпеки та фіксації несанкціонованих спроб доступу (id, user_id, resource, reason, attempted_at);",
]
for offset, text in enumerate(schema_rows):
    replace(128 + offset, '—', text)

# --- 4. Actors: two -> three ----------------------------------------------
replace(
    144,
    'Гравець (Студент) та Тренер',
    "Акторами системи є Гравець (player), Тренер (trainer) і Адміністратор (admin). Система реалізує 8 головних прецедентів; адміністратор додатково має доступ до журналу аудиту та метрик (UC-08).",
)

# --- 5. Evaluation formula: actual material + PST + minimax ----------------
replace(
    157,
    '1. Алгоритм детермінованої',
    "1. Алгоритм детермінованої статичної оцінки позиції (src/shared/eval-adapter.ts). Оцінка позиції E виражається у сантипішаках (1 пішак = 100 cp) і розраховується за формулою:",
)
replace(158, 'E = M_white', "E = Σ (M_i + PST_i) для білих − Σ (M_i + PST_i) для чорних,")
replace(
    159,
    'P_center',
    "де матеріальна цінність фігур: пішак (P) = 100, кінь (N) = 320, слон (B) = 330, тура (R) = 500, ферзь (Q) = 900, король (K) = 20000; PST_i — значення з шести piece-square tables (пішак, кінь, слон, тура, ферзь, король у мітельшпілі). Мат оцінюється як ±10000, нічия — 0. Далі виконується Alpha-Beta Minimax (типова глибина 1, для поглибленого аналізу — більша) з квієсценс-пошуком; найкращий хід повертається у UCI.",
)

# --- 6. Classifier: 5 -> 6 categories, conditional book/excellent ----------
replace(
    162,
    '5 ходів',
    "На основі величини ΔL хід класифікується за шістьма категоріями: blunder (груба помилка, ΔL > 200), mistake (помилка, 101 ≤ ΔL ≤ 200), inaccuracy (неточність, 51 ≤ ΔL ≤ 100), good (хороший хід, 0 ≤ ΔL ≤ 50), excellent (відмінний хід: хід збігається з best move і ΔL ≤ 10), book (теоретичний хід: halfMove ≤ 5 і ΔL ≤ 50). Умова для book не приховує ранніх помилок: якщо втрата перевищує 50 cp, хід отримує звичайну категорію.",
)

# --- 7. Leitner: 0-based level + optional SM-2 -----------------------------
replace(
    163,
    'R ∈ [1, 5]',
    "3. Алгоритм інтервального повторення (src/shared/repetition.ts). Типовим алгоритмом є Лейтнер із 0-базовим рівнем R ∈ [0, 4], який дорівнює кількості послідовних правильних відповідей. Інтервал повторення у днях I(R) задається вектором:",
)
replace(164, 'I = [1, 3, 7, 14, 30]', "I = [1, 3, 7, 14, 30].")
replace(
    165,
    'R_new = min(5, R + 1)',
    "Перша правильна відповідь (R = 0) призначає повторення через 1 день, друга (R = 1) — через 3 дні, далі 7, 14 і 30 днів; після п'ятої правильної відповіді інтервал залишається 30 днів. Помилка скидає рівень до 0 і призначає повторення наступного дня. Додатково реалізовано опційний алгоритм SM-2 (algorithm: 'sm2', оцінки again/hard/good/easy), який зберігає ease factor, кількість повторень та інтервал у puzzle_attempt.",
)

# --- 8. ECO wording and unmeasured worker limits ---------------------------
replace(
    181,
    'за класифікацією ECO',
    d.paragraphs[181].text.replace('за класифікацією ECO', 'за локальним ECO-довідником'),
)
replace(
    194,
    'використовується менше 25 МБ',
    "— Серверна сторона (середовище розгортання Edge Worker): середовище виконання Node.js v20+ або хмарний рантайм Cloudflare Workers Workerd; ліміт пам'яті ізольованого воркера — 128 МБ, ліміт процесорного часу залежить від тарифного плану Cloudflare. Це рекомендаційні межі платформи; фактичне споживання пам'яті й CPU в цій роботі не вимірювалося.",
)

# --- 9. Remove unverified 1000-game pagination claim -----------------------
replace(
    237,
    'пагінація списку з 1000 партій',
    "Додаткова верифікація нефункціональних вимог підтвердила: обмежувач частоти запитів (Rate Limiter) коректно повертає HTTP 429 із заголовком Retry-After, каскад оцінки підтримує Lichess Cloud, Stockfish HTTP (включно з локальним UCI-мостом) та детермінований Minimax-резерв, а аудит доступності axe-core на 6 панелях (desktop 1280×800 і mobile 390×844) зафіксував 0 критичних і серйозних порушень WCAG 2.2 AA при нульовому горизонтальному переповненні. Пагінація списку партій реалізована через limit/offset; окремий бенчмарк на 1000 партіях у цій роботі не виконувався, тому час < 200 мс не подається як виміряний факт.",
)

# --- 10. Conclusions: table list and 6 categories --------------------------
replace(
    244,
    'користувачі, сесії',
    "3. Спроєктовано реляційну схему бази даних із 10 таблиць у 3-й нормальній формі (користувачі, зв'язок тренера з учнями, партії, кеш оцінок позицій, ходи, класифікація ходів, вправи, спроби повторення, журнал відмов доступу та черга аналізу), побудовано відповідну ER-діаграму;",
)
replace(
    246,
    '5 категорій',
    "5. Програмно реалізовано алгоритми детермінованої статичної оцінки позицій у сантипішаках без громіздких бінарних залежностей, алгоритм класифікації ходів на 6 категорій якості за пороговими втратами переваги (включно з book), а також математичну модель інтервального повторення за методом Лейтнера з часовими інтервалами 1, 3, 7, 14 та 30 днів і опційний SM-2;",
)

# --- 11. Table 3.1 timings: latest local run ------------------------------
table = d.tables[1]
latest = ['15.82 ms', '69.50 ms', '1.11 ms', '1.51 ms', '0.56 ms', '0.98 ms']
for row, value in zip(table.rows[1:7], latest):
    p = row.cells[3].paragraphs[0]
    set_text(p, value)
print('OK table 3.1 timings')

# --- 12. Appendix A: actual evaluation and classification code ------------
appendix_a = """// src/shared/eval-adapter.ts
const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 }

// PAWN_PST, KNIGHT_PST, BISHOP_PST, ROOK_PST, QUEEN_PST, KING_MID_PST
// — шість таблиць 8×8; для чорних індекси дзеркаляться.

export function evaluatePositionStatic(chess: Chess): number {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? -10000 : 10000
  if (chess.isDraw()) return 0

  let totalScore = 0
  const board = chess.board()
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c]
      if (!piece) continue
      const value = PIECE_VALUES[piece.type] + getPstValue(piece.type, piece.square, piece.color)
      totalScore += piece.color === 'w' ? value : -value
    }
  }
  return totalScore
}

// evaluatePosition(fen, depth = 1) → Alpha-Beta Minimax + quiescence
// Повертає { score_cp, best_move, depth, source: 'minimax' }.

// src/shared/classifier.ts
export function classifyMove(input: ClassificationInput): ClassificationOutput {
  const { halfMove, uci, scoreBefore, scoreAfter, bestMoveBefore } = input
  const isWhite = halfMove % 2 === 1
  let rawLoss = isWhite ? scoreBefore - scoreAfter : scoreAfter - scoreBefore
  if (rawLoss < 0) rawLoss = 0
  const evalLoss = Math.round(rawLoss)

  if (halfMove <= 5 && evalLoss <= 50) return { category: 'book', evalLoss }
  if (bestMoveBefore && uci === bestMoveBefore && evalLoss <= 10)
    return { category: 'excellent', evalLoss }
  if (evalLoss > 200) return { category: 'blunder', evalLoss }
  if (evalLoss > 100) return { category: 'mistake', evalLoss }
  if (evalLoss > 50) return { category: 'inaccuracy', evalLoss }
  return { category: 'good', evalLoss }
}"""
replace(274, '// src/shared/eval-adapter.ts', appendix_a)

# --- 13. Appendix B: actual Leitner + SM-2 code ---------------------------
appendix_b = """// src/shared/repetition.ts
export const REPETITION_INTERVALS = [1, 3, 7, 14, 30] as const
export const MS_PER_DAY = 86_400_000

export function calculateNextReview(
  isCorrect: boolean,
  currentLevel = 0,
  now = Date.now(),
): number {
  if (!isCorrect) return now + REPETITION_INTERVALS[0] * MS_PER_DAY

  const level = Math.min(
    Math.max(0, currentLevel),
    REPETITION_INTERVALS.length - 1,
  )
  return now + REPETITION_INTERVALS[level] * MS_PER_DAY
}

// Опційний SM-2: rating 'again' | 'hard' | 'good' | 'easy'
export function calculateSM2(
  ratingOrQuality: SM2Rating | number,
  state: Partial<SM2State> = {},
  now = Date.now(),
): SM2Result {
  const quality = typeof ratingOrQuality === 'number'
    ? Math.max(0, Math.min(5, Math.round(ratingOrQuality)))
    : RATING_TO_QUALITY[ratingOrQuality] ?? 3

  let repetitions = state.repetitions ?? 0
  let easeFactor = state.easeFactor ?? 2.5
  let intervalDays = state.intervalDays ?? 0

  if (quality < 3) {
    repetitions = 0
    intervalDays = 1
  } else {
    if (repetitions === 0) intervalDays = 1
    else if (repetitions === 1) intervalDays = 6
    else intervalDays = Math.round(intervalDays * easeFactor)
    repetitions += 1
  }

  const qDiff = 5 - quality
  easeFactor += 0.1 - qDiff * (0.08 + qDiff * 0.02)
  if (easeFactor < 1.3) easeFactor = 1.3
  easeFactor = Math.round(easeFactor * 100) / 100

  return {
    repetitions,
    easeFactor,
    intervalDays,
    nextReviewAt: now + Math.max(1, intervalDays) * MS_PER_DAY,
  }
}"""
replace(277, 'LEITNER_INTERVALS_DAYS', appendix_b)

# --- 14. Bench mean: 8 -> 9 ms --------------------------------------------
replace(238, 'середньому часі 8 мс', d.paragraphs[238].text.replace('середньому часі 8 мс', 'середньому часі 9 мс'))

# --- 15. Insert the 10th table after the 9th (original paragraph 136) ------
# This is done last so all earlier replacements keep their original indices.
p136 = d.paragraphs[136]
new_xml = deepcopy(p136._p)
p136._p.addnext(new_xml)
p10 = Paragraph(new_xml, p136._parent)
set_text(
    p10,
    "10) analysis_job — стійка черга фонового аналізу партій (game_id PK, status ['queued'|'analyzing'|'complete'|'failed'], attempts, max_attempts, lease_until, last_error, created_at, updated_at); запис створюється в одній транзакції з партією та каскадно видаляється разом із нею.",
)
print('OK inserted 10) analysis_job')

d.save(PATH)
print('SAVED', PATH)
