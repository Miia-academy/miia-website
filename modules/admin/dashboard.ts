/**
 * Dati del cruscotto /admin per un periodo (ciclo di open day o periodo libero):
 * funnel a passaggi, confronto con il periodo prima e insight sui contatti.
 * Solo lettura.
 *
 * Ogni fonte si carica da sola: se una non risponde, i suoi passaggi mostrano
 * "non disponibile" e il resto della pagina resta visibile.
 */
import { neon } from '@neondatabase/serverless'
import { loadOpenday, romeDay } from '@modules/openday-accesso'
import { ga4ActiveUsers, ga4Site, type Ga4Site } from '@modules/admin/ga4'
import {
  buildCycles,
  currentPhase,
  pickPeriod,
  previousPeriod,
  type OpendayDay,
  type Period,
  type Phase,
} from '@modules/admin/periods'
import {
  channel,
  countContacts,
  insights,
  loadContacts,
  type Breakdown,
  type Channel,
  type Contatto,
} from '@modules/admin/contacts'
import { byChannel, lastUpdates, spendByCampaign, type AdvChannel, type Platform, type SpendTotals } from '@modules/admin/adv'

/** Sotto questo numero di risultati il costo per risultato è segnato come poco affidabile. */
export const FEW_RESULTS = 5

export type StepId = 'visite' | 'contatti' | 'brochure' | 'openday' | 'presenti' | 'iniziate' | 'iscritti'

export const STEP_LABELS: Record<StepId, string> = {
  visite: 'Visitatori del sito',
  contatti: 'Nuovi contatti',
  brochure: 'Brochure scaricate',
  openday: 'Iscritti all’open day',
  presenti: 'Presenti all’open day',
  iniziate: 'Iscrizioni iniziate',
  iscritti: 'Iscritti al corso',
}

export interface Step {
  id: StepId
  value: number | null
  /** Perché manca il numero. */
  note?: string
}

export interface FunnelData {
  period: Period
  steps: Step[]
  newsletter: number | null
  nuoviPerCanale: Record<Channel, number> | null
  iscrittiPerCanale: Record<Channel, number> | null
}

export interface CostPerResult {
  id: StepId
  costo: number | null
  pochiDati: boolean
}

export interface ChannelCost {
  spesa: number
  clic: number
  contatti: number
  costoContatto: number | null
  iscritti: number
  costoIscritto: number | null
}

export interface AdvData {
  current: (Record<AdvChannel, SpendTotals> & { totale: SpendTotals }) | null
  previous: (Record<AdvChannel, SpendTotals> & { totale: SpendTotals }) | null
  costi: CostPerResult[]
  perCanale: Record<AdvChannel, ChannelCost> | null
  ultimi: Partial<Record<Platform, string>>
  error?: string
}

export interface DashboardData {
  generatedAt: string
  today: string
  period: Period
  previous: FunnelData | null
  current: FunnelData
  phase: { phase: Phase; giorniAllaFine: number } | null
  cycles: Array<Pick<Period, 'id' | 'label' | 'from' | 'to'>>
  insights: Breakdown[] | null
  attivi: number | null
  totals: { newsletter: number | null; brochure: number | null }
  adv: AdvData
  site: SiteData
}

export interface SiteData {
  /** Sessioni, nuovi contatti e iscritti per canale; null se la fonte non risponde. */
  canali: Array<{ canale: Channel; sessioni: number | null; contatti: number | null; iscritti: number | null }>
  pagine: Ga4Site['pagine'] | null
}

/** Visite (Google Analytics) accanto a contatti e iscritti, con lo stesso criterio di canale. */
async function loadSite(period: Period, current: FunnelData, today: string): Promise<SiteData> {
  const ga4 =
    period.from > today
      ? null
      : await attempt('sito', () => ga4Site(period.from, period.to < today ? period.to : today))
  const sessioni = ga4 ? emptyChannels() : null
  for (const s of ga4?.sorgenti || []) sessioni![channel(s.sorgente, s.mezzo)] += s.sessioni
  const canali = (Object.keys(emptyChannels()) as Channel[])
    .map((canale) => ({
      canale,
      sessioni: sessioni ? sessioni[canale] : null,
      contatti: current.nuoviPerCanale?.[canale] ?? null,
      iscritti: current.iscrittiPerCanale?.[canale] ?? null,
    }))
    .filter((r) => r.sessioni || r.contatti || r.iscritti)
    .sort((a, b) => (b.sessioni ?? 0) - (a.sessioni ?? 0) || (b.contatti ?? 0) - (a.contatti ?? 0))
  return { canali, pagine: ga4?.pagine ?? null }
}

async function attempt<T>(label: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load()
  } catch (error) {
    console.error(`[admin/dashboard] ${label}:`, error)
    return null
  }
}

/** Iscrizioni dal database (schema iscrizioni) tra due giorni italiani, prove @miia.it escluse. */
export async function enrollmentCounts(from: string, to: string) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL mancante')
  const sql = neon(process.env.DATABASE_URL)
  const rows = (await sql`
    SELECT
      count(*) FILTER (WHERE (creata_il AT TIME ZONE 'Europe/Rome')::date BETWEEN ${from}::date AND ${to}::date)::int AS iniziate,
      count(*) FILTER (WHERE stato IN ('firmata', 'definitiva')
        AND (firmata_il AT TIME ZONE 'Europe/Rome')::date BETWEEN ${from}::date AND ${to}::date)::int AS iscritti
    FROM iscrizioni.iscrizioni
    WHERE email NOT LIKE '%@miia.it'
  `) as Array<{ iniziate: number; iscritti: number }>
  const signed = (await sql`
    SELECT provenienza ->> 'origine_sorgente' AS sorgente, provenienza ->> 'origine_mezzo' AS mezzo
    FROM iscrizioni.iscrizioni
    WHERE email NOT LIKE '%@miia.it' AND stato IN ('firmata', 'definitiva')
      AND (firmata_il AT TIME ZONE 'Europe/Rome')::date BETWEEN ${from}::date AND ${to}::date
  `) as Array<{ sorgente: string | null; mezzo: string | null }>
  const perCanale = emptyChannels()
  for (const r of signed) perCanale[channel(r.sorgente, r.mezzo)]++
  return { ...rows[0], perCanale }
}

const emptyChannels = (): Record<Channel, number> => ({
  push: 0,
  pull: 0,
  organico: 0,
  social: 0,
  email: 0,
  diretto: 0,
  altro: 0,
})

async function visits(period: Period, today: string): Promise<Step> {
  if (period.from > today) return { id: 'visite', value: null, note: 'periodo non ancora iniziato' }
  const result = await attempt('visite', () => ga4ActiveUsers(period.from, period.to < today ? period.to : today))
  if (result === null) {
    const configured = !!process.env.GA4_PROPERTY_ID
    return { id: 'visite', value: null, note: configured ? 'non disponibile' : 'Google Analytics da collegare' }
  }
  return { id: 'visite', value: result.users }
}

async function funnel(period: Period, contacts: Contatto[] | null, today: string): Promise<FunnelData> {
  const [visite, enrollments] = await Promise.all([
    visits(period, today),
    attempt('iscrizioni', () => enrollmentCounts(period.from, period.to)),
  ])
  const c = contacts ? countContacts(contacts, period) : null
  const fromBrevo = (id: StepId, value: number | undefined): Step =>
    c ? { id, value: value ?? 0 } : { id, value: null, note: 'non disponibile' }
  const presenti: Step =
    period.openday && period.openday > today
      ? { id: 'presenti', value: null, note: 'dopo l’open day' }
      : fromBrevo('presenti', c?.presenti)
  const fromDb = (id: StepId, value: number | undefined): Step =>
    enrollments ? { id, value: value ?? 0 } : { id, value: null, note: 'non disponibile' }
  return {
    period,
    newsletter: c ? c.newsletter : null,
    nuoviPerCanale: c ? c.nuoviPerCanale : null,
    iscrittiPerCanale: enrollments ? enrollments.perCanale : null,
    steps: [
      visite,
      fromBrevo('contatti', c?.nuovi),
      fromBrevo('brochure', c?.brochure),
      fromBrevo('openday', c?.openday),
      presenti,
      fromDb('iniziate', enrollments?.iniziate),
      fromDb('iscritti', enrollments?.iscritti),
    ],
  }
}

/** Giorni di open day da Storyblok, con i titoli degli eventi di quel giorno. */
export async function opendayDays(): Promise<OpendayDay[]> {
  const byDay = new Map<string, string[]>()
  for (const e of await loadOpenday()) {
    const day = romeDay(e.inizio)
    byDay.set(day, [...(byDay.get(day) || []), e.titolo || e.codice])
  }
  return Array.from(byDay, ([day, titoli]) => ({ day, titoli }))
}

export async function loadDashboard(
  query: Record<string, string | string[] | undefined> = {},
  now: Date = new Date()
): Promise<DashboardData> {
  const today = romeDay(now)
  const [days, contacts] = await Promise.all([
    attempt('open day', opendayDays),
    attempt('contatti', () => loadContacts(now.getTime())),
  ])
  const cycles = buildCycles(days || [])
  const period = pickPeriod(query, cycles, today)
  const prev = previousPeriod(period, cycles)

  const [current, previous] = await Promise.all([
    funnel(period, contacts, today),
    prev ? funnel(prev, contacts, today) : Promise.resolve(null),
  ])

  const attivi = contacts ? countContacts(contacts, period).attivi : null
  const [adv, site] = await Promise.all([loadAdv(period, prev, current), loadSite(period, current, today)])

  // Nel selettore: fino a 8 cicli, il più recente in alto, compresi i 2 prossimi
  const firstOpen = cycles.findIndex((c) => c.to >= today)
  const end = firstOpen === -1 ? cycles.length : Math.min(cycles.length, firstOpen + 2)
  const shown = cycles.slice(Math.max(0, end - 8), end)

  return {
    generatedAt: now.toISOString(),
    today,
    period,
    current,
    previous,
    phase: currentPhase(period, today),
    cycles: shown.map(({ id, label, from, to }) => ({ id, label, from, to })).reverse(),
    insights: attivi ? insights(attivi) : null,
    attivi: attivi ? attivi.length : null,
    totals: {
      newsletter: contacts ? contacts.filter((c) => c.attr.NEWSLETTER === true).length : null,
      brochure: contacts ? contacts.filter((c) => c.liste.includes(15)).length : null,
    },
    adv,
    site,
  }
}

const ratio = (spesa: number, n: number) => (n > 0 ? Number((spesa / n).toFixed(2)) : null)

/** Spesa push e pull del periodo, costo per risultato e costo per canale. */
export async function loadAdv(period: Period, prev: Period | undefined, current: FunnelData): Promise<AdvData> {
  const empty: AdvData = { current: null, previous: null, costi: [], perCanale: null, ultimi: {} }
  try {
    const [campaigns, before, ultimi] = await Promise.all([
      spendByCampaign(period.from, period.to),
      prev ? spendByCampaign(prev.from, prev.to) : Promise.resolve(null),
      lastUpdates(),
    ])
    const totals = byChannel(campaigns)
    const spesa = totals.totale.spesa
    const costi = current.steps
      .filter((s) => s.id !== 'visite')
      .map((s) => ({
        id: s.id,
        costo: s.value !== null && spesa > 0 ? ratio(spesa, s.value) : null,
        pochiDati: s.value !== null && s.value < FEW_RESULTS,
      }))
    const perCanale = Object.fromEntries(
      (['push', 'pull'] as const).map((k) => {
        const contatti = current.nuoviPerCanale?.[k] ?? 0
        const iscritti = current.iscrittiPerCanale?.[k] ?? 0
        return [
          k,
          {
            spesa: totals[k].spesa,
            clic: totals[k].clic,
            contatti,
            costoContatto: ratio(totals[k].spesa, contatti),
            iscritti,
            costoIscritto: ratio(totals[k].spesa, iscritti),
          },
        ]
      })
    ) as Record<AdvChannel, ChannelCost>
    return { current: totals, previous: before ? byChannel(before) : null, costi, perCanale, ultimi }
  } catch (error) {
    const missing = /does not exist/i.test(String((error as Error)?.message))
    if (!missing) console.error('[admin/dashboard] spesa ADV:', error)
    return { ...empty, error: missing ? 'da collegare' : 'non disponibile' }
  }
}
