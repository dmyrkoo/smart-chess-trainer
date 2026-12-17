import { useEffect, useState } from 'react'
import type { EvalResult } from '../../shared/eval-adapter'
import { parseBestMove, parseInfoLine, toEvalResult, type UciInfo } from '../../shared/uci'

// Browser-side Stockfish (GPL-3 asset in /engine/, see THIRD_PARTY_NOTICES.md).
// The worker is created lazily on first use, shared by all panels through a
// ref-count, and terminated when the last panel releases it.

export const LOCAL_ENGINE_URL = '/engine/stockfish.js'
export const LOCAL_ENGINE_DEPTH = 14
const STORAGE_KEY = 'sct.localEngine'
const CHANGE_EVENT = 'sct:local-engine-change'

export class LocalEngineError extends Error {}

interface Job {
  fen: string
  depth: number
  timeoutMs: number
}

let worker: Worker | null = null
let users = 0
let ready: Promise<void> | null = null
let lineHandler: ((line: string) => void) | null = null
let failHandler: ((err: Error) => void) | null = null
let chain: Promise<unknown> = Promise.resolve()

function resetWorker() {
  worker?.terminate()
  worker = null
  ready = null
  lineHandler = null
  failHandler = null
}

function ensureWorker(): Promise<void> {
  if (ready) return ready
  ready = new Promise<void>((resolve, reject) => {
    if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') {
      reject(new LocalEngineError('WebAssembly недоступний у цьому браузері.'))
      return
    }
    const w = new Worker(LOCAL_ENGINE_URL)
    worker = w
    const timer = setTimeout(() => {
      reject(new LocalEngineError('Локальний рушій не відповів вчасно.'))
    }, 15000)
    lineHandler = (line) => {
      if (line === 'uciok') {
        clearTimeout(timer)
        lineHandler = null
        resolve()
      }
    }
    failHandler = (err) => {
      clearTimeout(timer)
      reject(err)
    }
    w.onmessage = (ev: MessageEvent) => {
      const text = typeof ev.data === 'string' ? ev.data : String(ev.data)
      for (const line of text.split('\n')) lineHandler?.(line.trim())
    }
    w.onerror = (ev) => {
      ev.preventDefault()
      failHandler?.(new LocalEngineError('Не вдалося завантажити локальний рушій.'))
    }
    w.postMessage('uci')
  })
  ready.catch(() => resetWorker())
  return ready
}

function runJob(job: Job): Promise<EvalResult> {
  return new Promise<EvalResult>((resolve, reject) => {
    let lastInfo: UciInfo | null = null
    const timer = setTimeout(() => {
      worker?.postMessage('stop')
      finish(new LocalEngineError('Локальний рушій не встиг завершити аналіз.'))
    }, job.timeoutMs)

    function finish(err: Error | null, result?: EvalResult) {
      clearTimeout(timer)
      lineHandler = null
      failHandler = null
      if (err) {
        resetWorker()
        reject(err)
      } else if (result) resolve(result)
    }

    failHandler = (err) => finish(err)
    lineHandler = (line) => {
      const info = parseInfoLine(line)
      if (info) lastInfo = info
      const best = parseBestMove(line)
      if (best) finish(null, toEvalResult(job.fen, lastInfo, best))
    }
    worker!.postMessage('ucinewgame')
    worker!.postMessage(`position fen ${job.fen}`)
    worker!.postMessage(`go depth ${job.depth}`)
  })
}

/** Evaluates one position with the in-browser Stockfish (White-POV score). */
export function analyseLocally(
  fen: string,
  { depth = LOCAL_ENGINE_DEPTH, timeoutMs = 20000 }: { depth?: number; timeoutMs?: number } = {},
): Promise<EvalResult> {
  const run = chain.then(async () => {
    await ensureWorker()
    return runJob({ fen, depth, timeoutMs })
  })
  chain = run.catch(() => undefined)
  return run
}

/** Registers a panel as an engine user; the worker is terminated when the last user leaves. */
export function retainLocalEngine(): () => void {
  users++
  return () => {
    users = Math.max(0, users - 1)
    if (users === 0) resetWorker()
  }
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/** Opt-in toggle persisted in localStorage and shared between panels. */
export function useLocalEngineSetting(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabledState] = useState(readEnabled)

  useEffect(() => {
    const sync = () => setEnabledState(readEnabled())
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    return retainLocalEngine()
  }, [enabled])

  const setEnabled = (next: boolean) => {
    try {
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      // Storage unavailable (private mode): keep the in-memory value only.
    }
    setEnabledState(next)
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  return [enabled, setEnabled]
}

export const LOCAL_ENGINE_FALLBACK_MESSAGE = 'Локальний рушій недоступний — використано серверний аналіз.'
