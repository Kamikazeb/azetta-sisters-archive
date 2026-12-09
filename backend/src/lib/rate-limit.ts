/** Tiny in-memory rate limit for public forms (per IP). */
const hits = new Map<string, number[]>()

export function allow(key: string, max: number, windowMs: number) {
  const now = Date.now()
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (list.length >= max) {
    hits.set(key, list)
    return false
  }
  list.push(now)
  hits.set(key, list)
  if (hits.size > 10_000) hits.clear()
  return true
}
