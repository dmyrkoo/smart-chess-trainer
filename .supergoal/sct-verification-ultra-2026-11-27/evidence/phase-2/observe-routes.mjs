// Observe the in-process API calls made by the existing hermetic tests.
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const { app } = await import(pathToFileURL(resolve('src/worker/index.ts')).href)
const fetch = app.fetch.bind(app)
const roles = new Map()
app.fetch = async function (request, ...args) {
    const response = await fetch(request, ...args)
    const path = new URL(request.url).pathname
    const route = path.replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, ':id')
    const cookie = request.headers.get('cookie')
    const role = roles.get(cookie) ?? 'guest'
    const sessionCookie = response.headers.get('set-cookie')
    if (sessionCookie && (path === '/api/session' || path === '/api/demo/session')) {
        const session = await response.clone().json()
        roles.set(sessionCookie.split(';')[0], session.role)
    }
    process.stdout.write(`HTTP_RESULT ${request.method} ${route} ${role} ${response.status}\n`)
    return response
}

