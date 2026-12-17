import { isLocalDemoHost, isPrivateLanHost } from '../../shared/demo-host.ts'
import { Hono, type MiddlewareHandler } from 'hono'
import {
  createFreebuffAuth,
  isSameOriginRequest,
  type FreebuffAuth,
} from '@freebuff/auth'
import { getCookie, setCookie } from 'hono/cookie'
import type { Context, Env } from '../types.ts'
import { hash } from '../types.ts'
import { initialize } from '../db/schema.ts'
import type { Session, UserRole } from '../../shared/sct-types.ts'

let cached: { key: string; auth: FreebuffAuth } | undefined

export function authFor(env: Env) {
  if (!env.FREEBUFF_CLIENT_ID) return null
  const key = `${env.FREEBUFF_CLIENT_ID}|${env.FREEBUFF_ISSUER}|${env.APP_ORIGIN}`
  if (cached?.key !== key)
    cached = {
      key,
      auth: createFreebuffAuth({
        clientId: env.FREEBUFF_CLIENT_ID,
        issuer: env.FREEBUFF_ISSUER,
        baseUrl: env.APP_ORIGIN,
        allowInsecureLocalhost: env.APP_ORIGIN.startsWith('http://127.0.0.1:'),
      }),
    }
  return cached.auth
}

function localDemoOrigin(origin: string): boolean {
  try { return isLocalDemoHost(new URL(origin).hostname) } catch { return false }
}

/**
 * Dev only (APP_ORIGIN is localhost): also accept http://<private LAN IP>:<same port>,
 * so friends on the same Wi-Fi can open the dev server. Never applies to a deployed origin.
 */
function lanDevOrigin(appOrigin: string, origin: string): boolean {
  if (!localDemoOrigin(appOrigin)) return false
  try {
    const app = new URL(appOrigin)
    const req = new URL(origin)
    return req.protocol === 'http:' && req.port === app.port && isPrivateLanHost(req.hostname)
  } catch {
    return false
  }
}

export const authRouter = new Hono<Context>()

export const authMiddleware: MiddlewareHandler<Context> = async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  if (!c.env.DB || !c.env.APP_ORIGIN)
    return c.json({ error: 'Базу даних не підключено.' }, 503)

  if (c.req.method !== 'GET') {
    const origin = c.req.header('origin')
    const allowed =
      isSameOriginRequest(c.req.raw, c.env.APP_ORIGIN) ||
      (origin &&
        (origin === c.env.APP_ORIGIN ||
          origin === 'http://localhost:5184' ||
          origin === 'http://127.0.0.1:5184' ||
          lanDevOrigin(c.env.APP_ORIGIN, origin)))
    if (!allowed) {
      return c.json({ error: 'Міжсайтовий запит відхилено.' }, 403)
    }
  }

  if (
    c.req.method !== 'GET' &&
    c.req.method !== 'DELETE' &&
    c.req.path !== '/api/session' &&
    c.req.path !== '/api/demo/session' &&
    !c.req.header('content-type')?.startsWith('application/json')
  )
    return c.json({ error: 'Відправте JSON.' }, 415)

  await initialize(c.env.DB)

  const token = getCookie(
    c,
    c.env.APP_ORIGIN.startsWith('https:') ? '__Host-sct' : 'sct-local',
  )
  const stored =
    token && /^[a-f0-9]{64}$/.test(token)
      ? await c.env.DB.prepare(
        'SELECT id, name, role FROM users WHERE token_hash = ? AND expires_at > ?',
      )
        .bind(await hash(token), Date.now())
        .first<{ id: string; name: string; role: UserRole }>()
      : null

  const user = await authFor(c.env)?.getUser(c.req.raw)

  if (stored) {
    c.set('player', {
      ...stored,
      name: user?.name?.slice(0, 40) || stored.name,
      sub: user?.sub ?? null,
    })
  } else if (c.req.path !== '/api/session' && c.req.path !== '/api/demo/session') {
    return c.json({ error: 'Оновіть сторінку, щоб увійти як гість.' }, 401)
  }

  await next()
}

authRouter.post('/api/session', async (c) => {
  let player = c.get('player')
  const user = await authFor(c.env)?.getUser(c.req.raw)

  if (!player) {
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')

    player = {
      id: crypto.randomUUID(),
      name:
        user?.name?.slice(0, 40) ||
        `Гість ${Math.floor(1000 + Math.random() * 9000)}`,
      role: 'player' as UserRole,
      sub: user?.sub ?? null,
    }

    await c.env.DB.prepare(
      'INSERT INTO users (id, token_hash, name, role, sub, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        player.id,
        await hash(token),
        player.name,
        player.role,
        player.sub,
        Date.now() + 30 * 86400000,
        Date.now(),
      )
      .run()

    const secure = c.env.APP_ORIGIN.startsWith('https:')
    setCookie(c, secure ? '__Host-sct' : 'sct-local', token, {
      httpOnly: true,
      secure,
      sameSite: 'Lax',
      path: '/',
      maxAge: 30 * 86400,
    })
  }

  const session: Session = {
    id: player.id,
    name: player.name,
    role: player.role,
    signedIn: !!user,
    authEnabled: !!c.env.FREEBUFF_CLIENT_ID,
  }

  return c.json(session)
})

/**
 * Local-only demo login (D-03). Lets a developer switch between player/trainer/admin
 * without touching the database. Disabled whenever a real auth provider is configured.
 */
authRouter.post('/api/demo/session', async (c) => {
  if (!localDemoOrigin(c.env.APP_ORIGIN)) return c.json({ error: 'Не знайдено.' }, 404)
  if (c.env.FREEBUFF_CLIENT_ID) {
    return c.json(
      { error: 'Демо-вхід вимкнено у цьому середовищі.', reason: 'demo_disabled' },
      403,
    )
  }

  let body: { role?: string; name?: string }
  try {
    body = await c.req.json()
  } catch {
    body = {}
  }

  const role: UserRole =
    body.role === 'trainer' || body.role === 'admin' ? body.role : 'player'
  const name =
    body.name?.slice(0, 40) ||
    (role === 'trainer' ? 'Тренер (демо)' : role === 'admin' ? 'Адмін (демо)' : 'Учень (демо)')

  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  const id = crypto.randomUUID()

  await c.env.DB.prepare(
    'INSERT INTO users (id, token_hash, name, role, sub, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, await hash(token), name, role, null, Date.now() + 30 * 86400000, Date.now())
    .run()

  const secure = c.env.APP_ORIGIN.startsWith('https:')
  setCookie(c, secure ? '__Host-sct' : 'sct-local', token, {
    httpOnly: true,
    secure,
    sameSite: 'Lax',
    path: '/',
    maxAge: 30 * 86400,
  })

  const session: Session = {
    id,
    name,
    role,
    signedIn: true,
    authEnabled: false,
  }
  return c.json(session)
})
