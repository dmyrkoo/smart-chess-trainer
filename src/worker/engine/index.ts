import type { EngineLike } from '../../shared/eval-adapter.ts'

// Build-time flag (vite `define`, set by SCT_WASM_ENGINE=1). In the default build
// it is `false`, so the dynamic import below is dead code and neither the engine
// glue nor the .wasm module is emitted. Under `node --test` the identifier is not
// defined at all, hence the typeof guard.
declare const __SCT_WASM__: boolean | undefined

export const WASM_ENGINE_COMPILED = typeof __SCT_WASM__ !== 'undefined' && __SCT_WASM__ === true

let warned = false

/** Returns a fresh in-Worker Stockfish engine, or null when the build does not include it. */
export async function createEngineForRequest(evalMode: string | undefined): Promise<EngineLike | null> {
  if (evalMode !== 'wasm') return null
  if (typeof __SCT_WASM__ !== 'undefined' && __SCT_WASM__) {
    try {
      const { createWasmEngine } = await import('./wasm-stockfish.ts')
      return await createWasmEngine()
    } catch (err) {
      console.error('wasm engine failed to start, using minimax', err)
      return null
    }
  }
  if (!warned) {
    warned = true
    console.warn('EVAL_MODE=wasm but this build has no engine (rebuild with SCT_WASM_ENGINE=1); using minimax')
  }
  return null
}
