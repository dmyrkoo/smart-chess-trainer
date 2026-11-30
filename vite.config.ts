import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), cloudflare()],
  // Opt-in in-Worker Stockfish WASM (dev/local only; see README). Default build: false.
  define: { __SCT_WASM__: JSON.stringify(process.env.SCT_WASM_ENGINE === '1') },
  server: { port: 5184, strictPort: true },
})
