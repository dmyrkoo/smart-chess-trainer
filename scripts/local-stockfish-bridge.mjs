#!/usr/bin/env node
/**
 * Zero-dependency Node UCI-to-HTTP bridge for local Stockfish binaries.
 * Usage:
 *   node scripts/local-stockfish-bridge.mjs [path-to-stockfish.exe]
 *   STOCKFISH_BIN="C:\...\stockfish.exe" PORT=8765 node scripts/local-stockfish-bridge.mjs
 *
 * Compatible with `STOCKFISH_URL=http://127.0.0.1:8765/eval` in `src/shared/eval-adapter.ts`.
 */
import http from 'node:http'
import fs from 'node:fs'
import { spawn } from 'node:child_process'

const DEFAULT_BIN =
  'C:\\Users\\dmytr\\Documents\\ChessBase\\stockfish\\stockfish\\stockfish-windows-x86-64-universal.exe'
const STOCKFISH_BIN = process.argv[2] || process.env.STOCKFISH_BIN || DEFAULT_BIN
const PORT = Number(process.env.PORT || 8765)
const HOST = process.env.HOST || '127.0.0.1'

function evaluateWithUci(binPath, fen, depth = 12, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(binPath)) {
      reject(new Error(`Stockfish binary not found: ${binPath}`))
      return
    }

    const proc = spawn(binPath, [], { stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let settled = false
    let lastCp = null
    let lastMate = null
    let lastDepth = depth

    const finish = (err, result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        proc.kill()
      } catch {
        // ignore cleanup error
      }
      if (err) reject(err)
      else resolve(result)
    }

    const timer = setTimeout(() => {
      finish(new Error('Stockfish evaluation timed out'))
    }, timeoutMs)

    proc.on('error', (err) => finish(err))

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8')
      const lines = stdout.split(/\r?\n/)
      stdout = lines.pop() ?? ''

      for (const line of lines) {
        if (line.startsWith('info ')) {
          const depthMatch = line.match(/\bdepth\s+(\d+)/)
          if (depthMatch) lastDepth = Number(depthMatch[1])
          const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/)
          if (cpMatch) {
            lastCp = Number(cpMatch[1])
            lastMate = null
          }
          const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/)
          if (mateMatch) {
            lastMate = Number(mateMatch[1])
            lastCp = null
          }
        } else if (line.startsWith('bestmove ')) {
          const bestmove = line.split(/\s+/)[1] || ''
          // UCI reports score from side-to-move perspective; normalize to White's perspective.
          const isBlackTurn = fen.trim().split(/\s+/)[1] === 'b'
          const sign = isBlackTurn ? -1 : 1
          const score_cp = lastCp !== null ? lastCp * sign : undefined
          const mate = lastMate !== null ? lastMate * sign : null
          finish(null, {
            success: true,
            bestmove,
            ...(score_cp !== undefined ? { score_cp } : {}),
            mate,
            depth: lastDepth,
          })
          return
        }
      }
    })

    proc.stdin.write(`uci\nisready\nposition fen ${fen}\ngo depth ${depth}\n`)
  })
}

const server = http.createServer(async (req, res) => {
  const sendJson = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(body))
  }

  try {
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`)
    if (url.pathname === '/health') {
      const available = fs.existsSync(STOCKFISH_BIN)
      sendJson(available ? 200 : 503, { ok: available, engine: STOCKFISH_BIN })
      return
    }

    if (url.pathname === '/eval') {
      const fen = (url.searchParams.get('fen') || '').trim()
      const depth = Math.min(Math.max(Number(url.searchParams.get('depth') || 12), 1), 22)
      if (!fen || fen.split(/\s+/).length < 4) {
        sendJson(400, { success: false, error: 'Invalid or missing FEN' })
        return
      }
      if (!fs.existsSync(STOCKFISH_BIN)) {
        sendJson(503, { success: false, error: 'Stockfish binary not found' })
        return
      }
      const result = await evaluateWithUci(STOCKFISH_BIN, fen, depth)
      sendJson(200, result)
      return
    }

    sendJson(404, { success: false, error: 'Not found' })
  } catch (err) {
    sendJson(500, { success: false, error: err instanceof Error ? err.message : 'Internal error' })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`Stockfish bridge listening on http://${HOST}:${PORT} (bin=${STOCKFISH_BIN})`)
})
