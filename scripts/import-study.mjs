#!/usr/bin/env node
/**
 * Smart Chess Trainer — Study & Multi-PGN Importer (CLI)
 *
 * Batch-imports chess books / puzzle collections / PGN archives into a running
 * SCT server (default http://localhost:5184). Handles guest session creation,
 * same-origin headers, multi-game PGN splitting and automatic analysis.
 *
 * Usage:
 *   node scripts/import-study.mjs <file.pgn> [--url=http://localhost:5184] [--black] [--demo]
 */
import fs from 'node:fs'
import path from 'node:path'
import { splitMultiPgn, parsePgnHeaders } from '../src/shared/pgn-parser.ts'

const args = process.argv.slice(2)
const filePath = args.find((a) => !a.startsWith('--'))
const serverUrlArg = args.find((a) => a.startsWith('--url='))
const serverUrl = (serverUrlArg ? serverUrlArg.split('=')[1] : 'http://localhost:5184').replace(/\/$/, '')
const origin = new URL(serverUrl).origin
const defaultColor = args.includes('--black') ? 'b' : 'w'

console.log('♟️  Smart Chess Trainer — Study & Multi-PGN Importer')
console.log('───────────────────────────────────────────────────────')

if (!filePath || args.includes('--help')) {
  console.log(`
Використання:
  node scripts/import-study.mjs <шлях_до_файлу.pgn> [опції]

Опції:
  --url=http://...    URL сервера SCT (за замовчуванням: http://localhost:5184)
  --white             Імпортувати з точки зору білих (за замовчуванням)
  --black             Імпортувати з точки зору чорних
  --demo              Імпортувати демонстраційну колекцію шедеврів

Приклад:
  node scripts/import-study.mjs studies/opera_game.pgn --url=http://127.0.0.1:5184
`)
  if (!args.includes('--demo')) {
    process.exit(filePath ? 1 : 0)
  }
}

// Demo PGN collection if requested
const DEMO_STUDY = `
[Event "The Opera Game"]
[Site "Paris"]
[Date "1858.10.21"]
[Round "1"]
[White "Morphy, Paul"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]
[ECO "C41"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0

[Event "Légal's Mate"]
[Site "Paris"]
[Date "1750.01.01"]
[Round "1"]
[White "Légal, François"]
[Black "Saint Brie"]
[Result "1-0"]
[ECO "C41"]

1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0
`

let content = ''
if (args.includes('--demo') && !filePath) {
  content = DEMO_STUDY
  console.log('📖 Завантажено вбудовану навчальну колекцію (2 шедеври)')
} else {
  const fullPath = path.resolve(process.cwd(), filePath)
  if (!fs.existsSync(fullPath)) {
    console.error(`❌ Помилка: файл не знайдено: ${fullPath}`)
    process.exit(1)
  }
  content = fs.readFileSync(fullPath, 'utf8')
  console.log(`📖 Зчитано файл: ${path.basename(fullPath)} (${(content.length / 1024).toFixed(1)} КБ)`)
}

const games = splitMultiPgn(content)
console.log(`🔍 Знайдено партій у PGN: ${games.length}\n`)

if (games.length === 0) {
  console.log('Попередження: партій не знайдено. Перевірте формат PGN.')
  process.exit(0)
}

async function importAll() {
  // 1. Establish a guest session and capture the auth cookie.
  let cookie = ''
  try {
    const sessionRes = await fetch(`${serverUrl}/api/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: '{}',
    })
    const setCookie = sessionRes.headers.get('set-cookie')
    cookie = setCookie ? setCookie.split(';')[0] : ''
    if (cookie) {
      const session = await sessionRes.json()
      console.log(`👤 Сесію створено: ${session.name} (${session.role})`)
    }
  } catch (err) {
    console.error(`❌ Не вдалося підключитися до сервера ${serverUrl}: ${err.message}`)
    process.exit(1)
  }

  if (!cookie) {
    console.error(`❌ Сервер не повернув cookie сесії. Перевірте, що SCT запущено на ${serverUrl}`)
    process.exit(1)
  }

  const headers = {
    'Content-Type': 'application/json',
    Origin: origin,
    Cookie: cookie,
  }

  let successCount = 0
  let failedCount = 0

  for (let i = 0; i < games.length; i++) {
    const gamePgn = games[i]
    const meta = parsePgnHeaders(gamePgn)
    const title = `${meta.white} vs ${meta.black} (${meta.event}, ${meta.date})`
    process.stdout.write(`[${i + 1}/${games.length}] Імпорт: "${title}"... `)

    try {
      // Import auto-triggers full analysis (Lichess Cloud + minimax, classification, puzzles).
      const res = await fetch(`${serverUrl}/api/games/import`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ pgn: gamePgn, color: defaultColor }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        console.log(`⚠️  Пропущено: ${err.error || res.statusText}`)
        failedCount++
        continue
      }

      const summary = await res.json()
      console.log(
        `✅ ${summary.move_count} ходів · Зівки: ${summary.blunders} · Помилки: ${summary.mistakes} · Вправи: ${summary.puzzle_count}`,
      )
      successCount++
    } catch (err) {
      console.log(`❌ Помилка з'єднання: ${err.message}`)
      failedCount++
    }
  }

  console.log('\n───────────────────────────────────────────────────────')
  console.log(`🎉 Завершлено! Успішно імпортовано: ${successCount}, Помилок: ${failedCount}`)
}

importAll().catch((err) => {
  console.error('Критична помилка імпорту:', err)
  process.exit(1)
})
