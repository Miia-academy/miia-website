import { createHmac, timingSafeEqual } from 'node:crypto'
import { CREATIVE_PREFIX, DEFAULT_COVER, coverCodes, versionPath } from '@modules/cover'

/**
 * Generatore delle creatività alla pubblicazione (pages/api/creativita.ts):
 * Storyblok avvisa il sito, il sito aggiorna le pagine della Copertina e
 * avvia il workflow "Genera creatività" (scripts/creativita.mjs).
 */

/** True se la firma dell'avviso di Storyblok (HMAC-SHA1 del corpo) è giusta. */
export function validSignature(body: string, signature: unknown, secret: string): boolean {
  if (typeof signature !== 'string' || !secret) return false
  const expected = createHmac('sha1', secret).update(body).digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Chiave nell'indirizzo dell'avviso (…/api/creativita?chiave=…), per i piani
 * Storyblok che non permettono di impostare il segreto della firma.
 */
export function validKey(key: unknown, secret: string): boolean {
  if (typeof key !== 'string' || !secret) return false
  const a = Buffer.from(key)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

interface Blok {
  component?: string
  [key: string]: unknown
}

/** Il blocco Copertina della pagina, se c'è (è nel corpo, di solito per primo). */
export function findCover(content: unknown): Blok | undefined {
  const body = (content as { body?: unknown })?.body
  return Array.isArray(body) ? (body as Blok[]).find((blok) => blok?.component === 'cover') : undefined
}

/** Indirizzo della pagina sul sito: "home" è la radice. */
export function pagePath(fullSlug: string): string {
  const slug = fullSlug.replace(/^\/+|\/+$/g, '')
  return !slug || slug === 'home' ? '/' : `/${slug}`
}

/**
 * Pagine da aggiornare subito dopo la pubblicazione: la pagina, le sue versioni
 * per ogni Variante e le viste per le creatività (predefinita e Varianti).
 */
export function coverPaths(fullSlug: string, cover: Blok): string[] {
  const path = pagePath(fullSlug)
  const rest = path === '/' ? '' : path
  const codes = coverCodes(cover as { versions?: { id?: unknown }[] })
  return [
    path,
    ...codes.map((code) => versionPath(path, code)),
    ...[DEFAULT_COVER, ...codes].map((code) => `${CREATIVE_PREFIX}/${code}${rest}`),
  ]
}

/**
 * Impronta della Copertina pubblicata: se non cambia, il generatore non rifà
 * niente. Così la ripubblicazione fatta dal generatore stesso non lo riavvia.
 */
export function coverFingerprint(cover: Blok): string {
  return createHmac('sha1', 'copertina').update(JSON.stringify(cover)).digest('hex').slice(0, 16)
}
