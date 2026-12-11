/**
 * Contatti Brevo per il cruscotto: si leggono tutti (poche migliaia al massimo)
 * e si contano qui, per periodo, perché la ricerca di Brevo conosce solo "uguale a".
 * Restano in memoria qualche minuto, così cambiare periodo è veloce.
 */
import { brevoFetch } from '@modules/brevo'
import { romeDay } from '@modules/openday-accesso'
import { inPeriod, type Period } from '@modules/admin/periods'

/** Liste dei possibili studenti (STU): brochure, open day, interessati, newsletter, richieste e iscritti. */
export const PROSPECT_LISTS = [15, 16, 17, 18, 25, 26, 31, 32, 35, 43, 48]

const PAGE = 1000
const MAX_PAGES = 20
const CACHE_MS = 5 * 60 * 1000

export interface Contatto {
  id: number
  creato: string
  liste: number[]
  attr: Record<string, unknown>
}

let cache: { at: number; data: Contatto[] } | null = null

export function resetContactsCache() {
  cache = null
}

/** Tutti i contatti Brevo, con data di creazione in ora italiana. */
export async function loadContacts(now = Date.now()): Promise<Contatto[]> {
  if (cache && now - cache.at < CACHE_MS) return cache.data
  const all: Contatto[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await brevoFetch<{ contacts?: any[]; count?: number }>('/contacts', {
      method: 'GET',
      params: { limit: PAGE, offset: page * PAGE, sort: 'asc' },
    })
    const contacts = data.contacts || []
    for (const c of contacts) {
      all.push({
        id: Number(c.id),
        creato: c.createdAt ? romeDay(new Date(c.createdAt)) : '',
        liste: Array.isArray(c.listIds) ? c.listIds.map(Number) : [],
        attr: c.attributes || {},
      })
    }
    if (contacts.length < PAGE || all.length >= Number(data.count || 0)) break
  }
  cache = { at: now, data: all }
  return all
}

// --- Lettura degli attributi ---

export function values(value: unknown): string[] {
  if (value === null || value === undefined || value === '') return []
  const list = Array.isArray(value) ? value : String(value).split(/\s*,\s*/)
  return list.map((v) => String(v).trim().toLowerCase()).filter(Boolean)
}

const day = (value: unknown) => (typeof value === 'string' ? value.slice(0, 10) : '')

export function isProspect(c: Contatto): boolean {
  return c.liste.some((id) => PROSPECT_LISTS.includes(id)) || !!c.attr.BROCHURE_DATA || !!c.attr.OPENDAY_DATA
}

export function opendayDay(c: Contatto): string {
  return day(c.attr.OPENDAY_DATA) || day(c.attr.OPENDAY)
}

// --- Conteggi per periodo ---

export interface ContactCounts {
  nuovi: number
  newsletter: number
  brochure: number
  openday: number
  presenti: number
  /** Nuovi contatti del periodo per canale della prima visita. */
  nuoviPerCanale: Record<Channel, number>
  /** Contatti con almeno un'azione nel periodo: base degli insight. */
  attivi: Contatto[]
}

/**
 * Per un ciclo gli iscritti all'open day sono quelli segnati su quel giorno;
 * per un periodo libero, quelli con un open day che cade nel periodo.
 */
export function countContacts(contacts: Contatto[], period: Period): ContactCounts {
  const result: ContactCounts = {
    nuovi: 0,
    newsletter: 0,
    brochure: 0,
    openday: 0,
    presenti: 0,
    nuoviPerCanale: { push: 0, pull: 0, organico: 0, social: 0, email: 0, diretto: 0, altro: 0 },
    attivi: [],
  }
  for (const c of contacts) {
    if (!isProspect(c)) continue
    const nuovo = inPeriod(c.creato, period)
    const brochure = inPeriod(day(c.attr.BROCHURE_DATA), period)
    const od = opendayDay(c)
    const openday = period.openday ? od === period.openday : inPeriod(od, period)
    if (nuovo) {
      result.nuovi++
      result.nuoviPerCanale[channel(c.attr.ORIGINE_SORGENTE, c.attr.ORIGINE_MEZZO)]++
    }
    if (nuovo && c.attr.NEWSLETTER === true) result.newsletter++
    if (brochure) result.brochure++
    if (openday) {
      result.openday++
      if (c.attr.OPENDAY_PRESENTE === true) result.presenti++
    }
    if (nuovo || brochure || openday) result.attivi.push(c)
  }
  return result
}

// --- Insight sui contatti ---

export type Channel = 'push' | 'pull' | 'organico' | 'social' | 'email' | 'diretto' | 'altro'

export const CHANNEL_LABELS: Record<Channel, string> = {
  push: 'ADV push (Meta)',
  pull: 'ADV pull (Google Ads)',
  organico: 'Ricerca organica',
  social: 'Social (non a pagamento)',
  email: 'Email',
  diretto: 'Diretto',
  altro: 'Altro',
}

/** Canale della prima visita (ORIGINE_*), lo stesso criterio per contatti e iscrizioni. */
export function channel(source: unknown, medium: unknown): Channel {
  const s = String(source ?? '').toLowerCase()
  const m = String(medium ?? '').toLowerCase()
  const paid = /paid|cpc|ppc|ads|social_paid/.test(m)
  if (/facebook|instagram|meta|^fb$|^ig$|messenger/.test(s)) return paid ? 'push' : 'social'
  if (/google|bing/.test(s) && paid) return 'pull'
  if (m === 'organic' || /google|bing|yahoo|duckduckgo|ecosia/.test(s)) return 'organico'
  if (m === 'email' || /brevo|newsletter|sendinblue/.test(s)) return 'email'
  if (!s || s === '(direct)' || m === '(none)') return 'diretto'
  return 'altro'
}

export const CORSO_LABELS: Record<string, string> = {
  '1': 'Interni, primo livello',
  '2': 'Interni, secondo livello',
  '3': 'Moda, primo livello',
  '4': 'Moda, secondo livello',
}

const LABELS: Record<string, Record<string, string>> = {
  area: { interior: 'Interni', interni: 'Interni', fashion: 'Moda', moda: 'Moda' },
  scopo: {
    lavoro: 'Cambiare lavoro',
    aggiornamento: 'Aggiornare le competenze',
    interesse: 'Interesse personale',
    studio: 'Studio',
    altro: 'Altro',
  },
  inizio: {
    prossima: 'Prossima sessione',
    futura: 'Più avanti',
    nessuna: 'Nessuna preferenza',
    marzo: 'Marzo',
    ottobre: 'Ottobre',
  },
  sede: { padova: 'Padova', treviso: 'Treviso', bassano: 'Bassano' },
  frequenza: { serale: 'Serale', sabato: 'Sabato', diurno: 'Diurno' },
  fascia: { caldo: 'Caldo', tiepido: 'Tiepido', freddo: 'Freddo' },
}

export interface Breakdown {
  id: string
  titolo: string
  totale: number
  righe: Array<{ label: string; n: number }>
  nonIndicato: number
}

function breakdown(
  id: string,
  titolo: string,
  contacts: Contatto[],
  pick: (c: Contatto) => string[],
  labels: Record<string, string> = {}
): Breakdown {
  const counts = new Map<string, number>()
  let nonIndicato = 0
  for (const c of contacts) {
    const keys = Array.from(new Set(pick(c).map((v) => labels[v] || v)))
    if (!keys.length) nonIndicato++
    for (const k of keys) counts.set(k, (counts.get(k) || 0) + 1)
  }
  const righe = Array.from(counts, ([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n)
  return { id, titolo, totale: contacts.length, righe, nonIndicato }
}

/** Area, corso, scopo, quando iniziare, sede, frequenza, comportamento sul sito e provenienza dei contatti. */
export function insights(contacts: Contatto[]): Breakdown[] {
  const a = (c: Contatto, ...names: string[]) => names.flatMap((n) => values(c.attr[n]))
  return [
    breakdown('area', 'Area', contacts, (c) => a(c, 'INTERESSE_AREA'), LABELS.area),
    breakdown('corso', 'Corso', contacts, (c) => a(c, 'INTERESSE_CORSO'), CORSO_LABELS),
    breakdown('scopo', 'Scopo', contacts, (c) => a(c, 'INTERESSE_SCOPO', 'FINALITA'), LABELS.scopo),
    breakdown('inizio', 'Quando vuole iniziare', contacts, (c) => a(c, 'INTERESSE_INIZIO'), LABELS.inizio),
    breakdown('sede', 'Sede', contacts, (c) => a(c, 'INTERESSE_SEDE', 'SEDE'), LABELS.sede),
    breakdown('frequenza', 'Frequenza', contacts, (c) => a(c, 'INTERESSE_FREQUENZA', 'FREQUENZA'), LABELS.frequenza),
    breakdown('fascia', 'Interesse sul sito', contacts, (c) => a(c, 'SITO_FASCIA'), LABELS.fascia),
    breakdown('area_sito', 'Area più vista sul sito', contacts, (c) => a(c, 'SITO_AREA'), LABELS.area),
    breakdown(
      'provenienza',
      'Provenienza (prima visita)',
      contacts,
      (c) =>
        c.attr.ORIGINE_SORGENTE || c.attr.ORIGINE_MEZZO
          ? [CHANNEL_LABELS[channel(c.attr.ORIGINE_SORGENTE, c.attr.ORIGINE_MEZZO)]]
          : [],
    ),
  ]
}
