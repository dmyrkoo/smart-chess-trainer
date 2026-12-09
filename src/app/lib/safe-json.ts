/**
 * Safely parse a fetch Response as JSON, falling back to a clean Ukrainian
 * error message if the server/proxy returns non-JSON (e.g. 502 HTML or empty body).
 */
export async function safeJson<T>(res: Response, fallbackError: string): Promise<T & { error?: string }> {
  const text = await res.text()
  if (!text) {
    if (!res.ok) throw new Error(fallbackError)
    return {} as T & { error?: string }
  }
  try {
    return JSON.parse(text) as T & { error?: string }
  } catch {
    throw new Error(res.ok ? fallbackError : `${fallbackError} (HTTP ${res.status})`)
  }
}
