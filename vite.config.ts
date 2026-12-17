import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { type Connect, defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    cloudflare(),
    {
      name: 'sct-local-api-errors',
      enforce: 'post',
      configureServer(server) {
        // Keep Miniflare transport failures local to the affected API request.
        return () => {
          const handleError: Connect.ErrorHandleFunction = (error, req, res, next) => {
            if (!req.originalUrl?.startsWith('/api/') || !(error instanceof Error)
              || error.message !== 'fetch failed' || !error.stack?.includes('Miniflare.dispatchFetch')
              || res.headersSent) {
              return next(error)
            }
            server.config.logger.error(`[SCT] ${req.originalUrl.split('?')[0]}: ${error.stack}`)
            res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' })
            res.end(JSON.stringify({ error: 'Втрачено зв’язок із локальним сервером. Перевірте результат дії.' }))
          }
          server.middlewares.use(handleError)
        }
      },
    },
  ],
  // Opt-in in-Worker Stockfish WASM (dev/local only; see README). Default build: false.
  define: { __SCT_WASM__: JSON.stringify(process.env.SCT_WASM_ENGINE === '1') },
  server: { port: 5184, strictPort: true },
})
