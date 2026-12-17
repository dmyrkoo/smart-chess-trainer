export function isLocalDemoHost(hostname: string): boolean {
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname.toLowerCase())
}

/** Private IPv4 (RFC 1918): a friend's phone or laptop on the same Wi-Fi. */
export function isPrivateLanHost(hostname: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname)
  if (!m) return false
  const [a, b, c, d] = m.slice(1).map(Number)
  if ([a, b, c, d].some((n) => n > 255)) return false
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
}

/** Demo login and the role picker: localhost, or the dev server opened from the LAN. */
export function isDemoHost(hostname: string): boolean {
  return isLocalDemoHost(hostname) || isPrivateLanHost(hostname)
}
