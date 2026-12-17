// In-Worker Stockfish WASM engine (opt-in: SCT_WASM_ENGINE=1 build + EVAL_MODE=wasm).
// The .wasm is a static import, so the Cloudflare Vite plugin ships it as a
// precompiled WebAssembly.Module (workerd forbids compiling wasm from bytes at
// runtime). The engine is single-threaded: no shared memory, no filesystem, no sub-workers.
import factory, { type StockfishModule } from './generated/stockfish.mjs'
import wasmModule from './generated/stockfish.wasm'
import type { EngineLike, EvalResult } from '../../shared/eval-adapter.ts'
import { parseBestMove, parseInfoLine, toEvalResult, type UciInfo } from '../../shared/uci.ts'

type LineHandler = (line: string) => void

/**
 * Creates one engine instance. Instances are per request (or per analysis job):
 * workerd does not allow promises resolved by one request's events to be awaited
 * from another, so nothing is cached across requests.
 */
export async function createWasmEngine(): Promise<EngineLike> {
  let onLine: LineHandler | null = null
  const mod: StockfishModule = await factory({
    instantiateWasm(imports, done) {
      void WebAssembly.instantiate(wasmModule, imports).then((instance) => done(instance, wasmModule))
      return {}
    },
    listener: (line) => onLine?.(String(line)),
  })

  while (mod._isReady && !mod._isReady()) {
    await new Promise((resolve) => setTimeout(resolve, 5))
  }

  const command = (cmd: string) =>
    mod.ccall('command', null, ['string'], [cmd], { async: /^go\b/.test(cmd) })

  command('uci')
  let chain: Promise<unknown> = Promise.resolve()

  const runOne = (fen: string, depth: number, timeoutMs: number) =>
    new Promise<EvalResult>((resolve, reject) => {
      let lastInfo: UciInfo | null = null
      const timer = setTimeout(() => {
        onLine = null
        command('stop')
        reject(new Error('wasm engine timeout'))
      }, timeoutMs)
      onLine = (line) => {
        const info = parseInfoLine(line)
        if (info) lastInfo = info
        const best = parseBestMove(line)
        if (best) {
          clearTimeout(timer)
          onLine = null
          resolve(toEvalResult(fen, lastInfo, best))
        }
      }
      command('ucinewgame')
      command(`position fen ${fen}`)
      command(`go depth ${depth}`)
    })

  return {
    analyse(fen, depth, timeoutMs) {
      const run = chain.then(() => runOne(fen, depth, timeoutMs))
      chain = run.catch(() => undefined)
      return run
    },
  }
}
