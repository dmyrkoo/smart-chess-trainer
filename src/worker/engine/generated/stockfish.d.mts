// Types for the generated (gitignored) Stockfish.js ES-module wrapper; see scripts/copy-engine.mjs.
export interface StockfishModule {
  ccall(name: string, returnType: null, argTypes: string[], args: unknown[], opts?: { async?: boolean }): unknown
  _isReady?: () => boolean
  _isSearching?: () => boolean
  onDoneSearching?: () => void
}

export interface StockfishFactoryArgs {
  instantiateWasm: (
    imports: WebAssembly.Imports,
    done: (instance: WebAssembly.Instance, module?: WebAssembly.Module) => void,
  ) => object
  listener: (line: string) => void
}

declare const factory: (args: StockfishFactoryArgs) => Promise<StockfishModule>
export default factory
