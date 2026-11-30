# Durable analysis queue — 50 parallel imports (2026-11-30)

Command: `npm run build && npm run stress:imports` (and `-- --restart-drill`). The script starts its own
`wrangler dev` on the built worker (port 8791, private local D1 state), `EVAL_MODE=static` (deterministic
minimax, no external API), 50 distinct legal games (40–89 plies) spread over 5 guest sessions so the
import rate limit (10/min/user) stays enabled. Queue health is read from `GET /api/admin/metrics` → `queue`.

| Run | Accepted | Terminal | Complete | Failed | Stuck | Import p50 / p95 / max | Analysis done p50 / p95 / max |
|---|---|---|---|---|---|---|---|
| Normal | 50 | 50 | 50 | 0 | **0** | 6315 / 8611 / 9102 ms | 122212 / 216978 / 219356 ms |
| Restart drill (server killed 2 s after imports, restarted) | 50 | 50 | 50 | 0 | **0** | 4810 / 6469 / 6668 ms | 123097 / 236151 / 240264 ms |

Raw JSON:

```json
{"mode":"normal","eval_mode":"static","games":50,"accepted":50,"terminal":50,"complete":50,"failed":0,"stuck":0,"queue":{"queued":0,"analyzing":0,"complete":50,"failed":0,"stuck":0},"p50_ms":122212,"p95_ms":216978,"max_ms":219356,"retries_429":0,"import_p95_ms":8611,"import_p50_ms":6315,"import_max_ms":9102}
{"mode":"restart-drill","eval_mode":"static","games":50,"accepted":50,"terminal":50,"complete":50,"failed":0,"stuck":0,"queue":{"queued":0,"analyzing":0,"complete":50,"failed":0,"stuck":0},"p50_ms":123097,"p95_ms":236151,"max_ms":240264,"retries_429":0,"import_p95_ms":6469,"import_p50_ms":4810,"import_max_ms":6668}
```

Environment: AMD Ryzen 5 5600H with Radeon Graphics, Node v26.3.1, Windows 10, wrangler dev (single local workerd isolate).

Notes:
- Locally every request and every analysis share one single-threaded isolate. Static minimax costs ≈ 3.5 s CPU
  per game, so 50 games need ≈ 3 min of pure CPU; the 600 s window is a CPU budget, not a queue limit.
  In production each request gets its own CPU budget and the queue is drained by waitUntil, polls and cron.
- Found and fixed during this test: imports used to wait behind background analysis (sequential
  `crypto.subtle.digest` per ply + CPU waves without yielding; import latency ≈ 171 s). Fix: parallel position
  hashing in `createGame` + an event-loop yield before each evaluated position + a per-isolate drain pool
  (`MAX_ACTIVE_DRAINS = 2`). Single-import QR-01 (`scripts/perf-qr01.mjs`) stays < 0.2 s.
- Restart drill: jobs interrupted mid-lease were reclaimed after the 60 s lease expired; queued jobs were
  picked up by status-poll rescue (stale > 5 s) and the drain worker loop. No job was lost or duplicated.
