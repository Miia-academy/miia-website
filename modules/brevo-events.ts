/**
 * Event names and properties shared by GTM and Brevo (Ambito 3 spec, 22/10).
 *
 * The same name goes to the GTM dataLayer and to Brevo: submit_{event}_form.
 * Brevo events are light: only the data of that action, from a fixed list.
 * Everything else lives on the contact.
 */

export const EVENTS = {
  brochure: 'submit_brochure_form',
  news: 'submit_news_form',
  info: 'submit_info_form',
  /** Candidatura di un docente (pagina /docenti, modulo moduli/candidatura-docente). */
  teacher: 'submit_teacher_form',
  openday: 'submit_openday_form',
  presence: 'submit_presence_form',
  answer: 'submit_answer_form',
  enrollment: 'submit_enrollment_form',
  signature: 'submit_signature_form',
  /** Recesso o annullamento di un'iscrizione firmata: fa uscire dalle automazioni dell'iscrizione. */
  cancellation: 'submit_cancellation_form',
} as const

/**
 * Storyblok "tracking" values before the switch to main: the forms still say
 * download, contact and open_day until the content is migrated
 * (scripts/storyblok-ambito3.mjs). Both old and new values give the new name.
 */
const LEGACY_TRACKING: Record<string, string> = {
  download: 'brochure',
  contact: 'info',
  open_day: 'openday',
}

/** Tracking value of a Storyblok form, with old names mapped to the new ones. */
export function normalizeTracking(tracking: unknown): string | undefined {
  const value = Array.isArray(tracking) ? tracking[0] : tracking
  if (typeof value !== 'string' || !value.trim()) return undefined
  const clean = value.trim()
  return LEGACY_TRACKING[clean] || clean
}

/** Event name of a form, the same for GTM and Brevo. */
export function formEventName(tracking: unknown): string {
  return `submit_${normalizeTracking(tracking) || 'form'}_form`
}

/** Properties every event may carry: the data of the action and where the visit came from. */
export const EVENT_PROPERTIES = [
  'area',
  'programma',
  'corso',
  'scopo',
  'openday',
  'openday_data',
  'openday_codice',
  'openday_docenti',
  'openday_agevolato',
  'ultima_sorgente',
  'ultima_mezzo',
  'ultima_campagna',
  'ultima_pagina',
] as const

/** Extra properties of the events the server sends on its own. */
export const SERVER_EVENT_PROPERTIES: Record<string, readonly string[]> = {
  [EVENTS.presence]: ['ritardo'],
  [EVENTS.answer]: ['tipo', 'valore', 'fase'],
  [EVENTS.signature]: ['sede', 'inizio', 'modalita', 'offerta_open_day'],
}

type Primitive = string | number | boolean

/** Keeps only the properties allowed for that event, dropping empty values. */
export function pickEventProperties(
  eventName: string,
  raw: Record<string, unknown>
): Record<string, Primitive> {
  const allowed = new Set<string>([...EVENT_PROPERTIES, ...(SERVER_EVENT_PROPERTIES[eventName] || [])])
  const properties: Record<string, Primitive> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.has(key)) continue
    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      properties[key] = value
    } else if (typeof value === 'string' && value.trim()) {
      properties[key] = value.trim().slice(0, 500)
    }
  }
  return properties
}

/** The visit source sent with an event: only the ultima_* properties in the list. */
export function sourceEventProperties(raw: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {}
  for (const key of ['ultima_sorgente', 'ultima_mezzo', 'ultima_campagna', 'ultima_pagina']) {
    const value = raw[key]
    if (typeof value === 'string' && value.trim()) result[key] = value.trim()
  }
  return result
}

/** Brevo shows booleans in events as "0"/"1", and "0" counts as true in a template condition: "si"/"no" reads safely */
export const siNo = (value: unknown) => (typeof value === 'boolean' ? (value ? 'si' : 'no') : undefined)

/**
 * GTM dataLayer event of a site form: the event name plus what the ad tags need
 * to tell the funnel steps apart (course, area, level and, for the open day, its code).
 * Nothing personal: the email and the other fields stay in Brevo.
 */
export function gtmFormEvent(
  eventName: string,
  properties: Record<string, string | number | boolean>,
  eventId?: string
): Record<string, string> {
  const text = (key: string) => {
    const value = properties[key]
    return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
  }
  const data: Record<string, string> = { event: eventName }
  // Same code as the server event to Meta (modules/meta-capi.ts), so Meta counts one
  if (eventId) data.event_id = eventId
  if (text('corso')) data.course = text('corso')
  if (text('area')) data.area = text('area')
  if (text('programma')) data.programma = text('programma')
  if (eventName === EVENTS.openday && text('openday_codice')) data.openday_codice = text('openday_codice')
  return data
}
