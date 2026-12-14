/**
 * Schede schema.org (JSON-LD) per motori di ricerca e assistenti AI.
 *
 * Descrivono quello che la pagina già mostra: chi è la scuola, le sedi e, nelle pagine
 * corso, il corso con le sue edizioni. I dati arrivano da Storyblok (sedi e corsi), già
 * caricati per la pagina: niente da compilare a mano.
 */
import { SITE_NAME, SITE_URL } from '@config/site'
import { CORSI, SEDI } from '@config/corsi'
import type { ProcessedCourse, ProcessedLocation } from '@modules/cache'
import { plainText } from '@components/meta'

type JsonLd = Record<string, unknown>

export const ORGANIZATION_ID = `${SITE_URL}/#organizzazione`

/** Recapiti pubblici, come nella pagina /contatti. */
const CONTATTI = {
  telephone: '+39 800 913 149',
  email: 'info@miia.it',
}

/** Indirizzo scritto su più righe in Storyblok, in una riga sola. */
export function oneLine(text: string | undefined): string {
  return (text || '')
    .split('\n')
    .map((line) => line.trim().replace(/^-\s*/, ''))
    .filter(Boolean)
    .join(', ')
}

/** Coordinate scritte in Storyblok come "lat/long". */
function geo(gps: string | undefined): JsonLd | undefined {
  const [latitude, longitude] = (gps || '').split('/').map(Number)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined
  return { '@type': 'GeoCoordinates', latitude, longitude }
}

/** Una sede come luogo. */
export function place(location: ProcessedLocation): JsonLd {
  return {
    '@type': 'Place',
    name: `${SITE_NAME} ${location.title || ''}`.trim(),
    address: { '@type': 'PostalAddress', streetAddress: oneLine(location.address), addressCountry: 'IT' },
    ...(geo(location.gps) && { geo: geo(location.gps) }),
    ...(location.direction && { hasMap: location.direction }),
  }
}

/** La scuola, con le sedi. Va in tutte le pagine. */
export function organization(locations: ProcessedLocation[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    '@id': ORGANIZATION_ID,
    name: SITE_NAME,
    alternateName: 'MIIA',
    url: `${SITE_URL}/`,
    ...CONTATTI,
    location: locations.map(place),
  }
}

/** Nome del corso dal titolo della pagina, senza il marchio in fondo ("… | MIIA" o "… MIIA"). */
export function courseName(title: unknown): string {
  return plainText(title).replace(/\s+MIIA$/i, '')
}

/** Il corso della pagina, dalla tabella dei corsi: /corsi/<indirizzo> e /corsi/<indirizzo>/<sede>. */
export function coursePage(path: string): { indirizzo: string; sede?: string } | null {
  const [first, indirizzo, sede, ...rest] = path.replace(/^\/+|\/+$/g, '').split('/')
  if (first !== 'corsi' || rest.length || !CORSI.some((corso) => corso.indirizzo === indirizzo)) return null
  if (sede && !(SEDI as readonly string[]).includes(sede)) return null
  return { indirizzo, sede }
}

/** Data di Storyblok ("2027-03-16 00:00") come giorno ISO. */
function day(value: string | undefined): string | undefined {
  return /^\d{4}-\d{2}-\d{2}/.test(value || '') ? value!.slice(0, 10) : undefined
}

const GIORNI: Record<string, string> = {
  Lunedì: 'Monday',
  Martedi: 'Tuesday',
  Mercoledì: 'Wednesday',
  Giovedì: 'Thursday',
  Venerdì: 'Friday',
  Sabato: 'Saturday',
}

/** Un'edizione del corso (sede, date, giorni e orari). */
function courseInstance(course: ProcessedCourse, locations: ProcessedLocation[]): JsonLd {
  const location = locations.find((l) => l.uuid === (typeof course.location === 'string' ? course.location : course.location?.uuid))
  const [startTime, endTime] = (course.hours?.find(Boolean) || '').split('/')
  const byDay = (course.days || []).map((d) => GIORNI[d]).filter(Boolean)
  return {
    '@type': 'CourseInstance',
    name: course.title,
    courseMode: 'Onsite',
    ...(location && { location: place(location) }),
    ...(day(course.starts) && { startDate: day(course.starts) }),
    ...(day(course.ends) && { endDate: day(course.ends) }),
    ...(byDay.length &&
      startTime && {
        courseSchedule: {
          '@type': 'Schedule',
          byDay: byDay.map((d) => `https://schema.org/${d}`),
          startTime,
          endTime,
          repeatFrequency: 'P1W',
        },
      }),
  }
}

/**
 * Il corso, nella pagina del corso (tutte le edizioni future) o di una sede (solo quelle
 * della sede). Nome e descrizione sono quelli dei metadati della pagina.
 */
export function course(
  page: { indirizzo: string; sede?: string },
  meta: { title: string; description: string; url: string },
  courses: ProcessedCourse[],
  locations: ProcessedLocation[],
  today: string
): JsonLd | null {
  const path = `corsi/${page.indirizzo}`
  const editions = courses
    .filter((c) => c.fullSlug?.startsWith(`${path}/`))
    .filter((c) => !page.sede || c.page?.cached_url?.replace(/\/+$/, '') === `${path}/${page.sede}`)
    .filter((c) => !day(c.starts) || day(c.starts)! >= today)
    .sort((a, b) => (a.starts || '9999').localeCompare(b.starts || '9999'))
  if (!meta.title) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: meta.title,
    ...(meta.description && { description: meta.description }),
    url: meta.url,
    inLanguage: 'it',
    provider: { '@id': ORGANIZATION_ID },
    ...(editions.length && { hasCourseInstance: editions.map((c) => courseInstance(c, locations)) }),
  }
}
