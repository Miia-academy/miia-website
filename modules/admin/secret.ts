import { timingSafeEqual } from 'crypto'

/** Confronto a tempo costante: il tempo di risposta non dice quanto del valore è giusto. */
export function sameSecret(value: unknown, expected: string | undefined): boolean {
  if (typeof value !== 'string' || !expected) return false
  const a = Buffer.from(value)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
