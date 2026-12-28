import { createHash } from 'node:crypto'
import { META_API_VERSION } from '@modules/admin/meta'
import { EVENTS } from '@modules/brevo-events'

/**
 * Invio dei moduli a Meta dal server (Conversions API), in aggiunta al pixel.
 *
 * Solo quando la persona dà il consenso marketing in quell'invio (casella del
 * modulo o banner): chi chiama deve controllarlo. Serve quando il browser blocca
 * il pixel. Lo stesso event_id va nel pixel (GTM), così Meta conta un solo evento.
 * Email e telefono sono sospesi: la casella del modulo non dice ancora che vanno
 * a Meta. Fino ad allora l'evento usa solo i codici del pixel (_fbp, _fbc).
 */
export const META_PIXEL_ID = '1617785008472313'
const TIMEOUT_MS = 2500

/** Stessi nomi dei tag GTM. */
export const META_EVENTS: Record<string, string> = {
  [EVENTS.brochure]: 'Lead',
  [EVENTS.openday]: 'CompleteRegistration',
  [EVENTS.news]: 'Subscribe',
  [EVENTS.enrollment]: 'InitiateCheckout',
  [EVENTS.info]: 'Contact',
}

/** Da accendere solo quando la casella del modulo nomina email, telefono e Meta. */
export const INVIA_CONTATTI_A_META = false

export interface CapiInput {
  eventName?: string
  eventId?: unknown
  email: string
  phone?: unknown
  page?: unknown
  course?: unknown
  /** Click id salvato con la provenienza, per esempio "fbclid:abc" */
  clickId?: unknown
  fbp?: string
  fbc?: string
  userAgent?: string
}

const hash = (value: string) => createHash('sha256').update(value).digest('hex')

/** Solo cifre con prefisso internazionale; i numeri italiani senza prefisso prendono 39. */
export function normalizePhone(raw: unknown): string | undefined {
  if (typeof raw !== 'string' && typeof raw !== 'number') return undefined
  const text = String(raw).trim()
  const digits = text.replace(/\D/g, '').replace(/^00/, '')
  if (digits.length < 8 || digits.length > 15) return undefined
  if (text.startsWith('+') || text.startsWith('00')) return digits
  return digits.length <= 10 ? `39${digits}` : digits
}

export const validEventId = (raw: unknown): string | undefined =>
  typeof raw === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(raw) ? raw : undefined

export function buildCapiEvent(
  input: CapiInput,
  now = Date.now(),
  contatti: boolean = INVIA_CONTATTI_A_META
): Record<string, unknown> | null {
  const name = input.eventName ? META_EVENTS[input.eventName] : undefined
  const eventId = validEventId(input.eventId)
  // Senza codice comune Meta conterebbe due volte lo stesso invio
  if (!name || !eventId) return null

  const phone = contatti ? normalizePhone(input.phone) : undefined
  const click = typeof input.clickId === 'string' && input.clickId.startsWith('fbclid:') ? input.clickId.slice(7) : ''
  const fbc = input.fbc || (click ? `fb.1.${now}.${click}` : undefined)
  // Senza contatti e senza codici del pixel Meta non può collegare l'evento
  if (!contatti && !input.fbp && !fbc) return null
  const page = typeof input.page === 'string' && /^\/[\w\-/]*$/.test(input.page) ? input.page : '/'

  return {
    event_name: name,
    event_time: Math.floor(now / 1000),
    event_id: eventId,
    action_source: 'website',
    event_source_url: `https://miia.it${page}`,
    user_data: {
      ...(contatti ? { em: [hash(input.email.trim().toLowerCase())] } : {}),
      ...(phone ? { ph: [hash(phone)] } : {}),
      ...(input.fbp ? { fbp: input.fbp } : {}),
      ...(fbc ? { fbc } : {}),
      ...(input.userAgent ? { client_user_agent: input.userAgent } : {}),
    },
    ...(typeof input.course === 'string' && input.course ? { custom_data: { content_name: input.course.slice(0, 100) } } : {}),
  }
}

/** Non lancia mai: un errore di Meta non deve toccare l'invio del modulo. */
export async function sendCapiEvent(input: CapiInput): Promise<boolean> {
  // Solo dal sito vero: anteprime e prove non devono creare conversioni
  if (process.env.VERCEL_ENV !== 'production') return false
  const token = process.env.META_ACCESS_TOKEN
  const event = buildCapiEvent(input)
  if (!token || !event) return false
  try {
    const response = await fetch(`https://graph.facebook.com/${META_API_VERSION}/${META_PIXEL_ID}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data: [event] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.ok) return true
    const body = await response.json().catch(() => ({}))
    console.error('[Meta CAPI] Evento rifiutato:', response.status, body?.error?.message || '')
  } catch (error) {
    console.error('[Meta CAPI] Invio non riuscito:', error instanceof Error ? error.message : 'errore')
  }
  return false
}
