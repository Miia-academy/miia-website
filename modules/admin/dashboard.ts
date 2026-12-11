/**
 * Numeri del cruscotto /admin: visite, newsletter, brochure, prossimo open day,
 * iscrizioni iniziate e iscritti. Solo lettura.
 *
 * Ogni numero si carica da solo: se una fonte non risponde, il suo riquadro
 * mostra "non disponibile" e gli altri restano visibili.
 */
import { neon } from '@neondatabase/serverless'
import { brevoFetch } from '@modules/brevo'
import { loadOpenday, romeDay, fase, quandoTesto } from '@modules/openday-accesso'
import { ga4ActiveUsers } from '@modules/admin/ga4'

/** Lista Brevo "STU | Brochure". */
export const BROCHURE_LIST_ID = 15
/** Giorni del periodo recente mostrato sotto ogni numero. */
export const PERIOD_DAYS = 30

export interface Kpi {
  /** Numero principale; null = fonte non disponibile. */
  value: number | null
  /** Riga sotto il numero (periodo recente, dettagli). */
  hint?: string
  /** Perché manca il numero. */
  error?: string
}

export interface NextOpenday {
  quando: string
  giorno: string
  titoli: string[]
  iscritti: number | null
}

export interface DashboardData {
  generatedAt: string
  visite: Kpi
  newsletter: Kpi
  brochure: Kpi
  openday: Kpi & { prossimo?: NextOpenday }
  iniziate: Kpi
  iscritti: Kpi
}

function daysAgo(days: number, now: Date): Date {
  return new Date(now.getTime() - days * 86400000)
}

async function safe<T extends Kpi>(load: () => Promise<T>, label: string): Promise<T | Kpi> {
  try {
    return await load()
  } catch (error) {
    console.error(`[admin/dashboard] ${label}:`, error)
    return { value: null, error: 'non disponibile' }
  }
}

/** Quanti contatti Brevo rispondono alla ricerca: legge solo il totale (limit 1). */
export async function brevoCount(params: Record<string, string | number | undefined>): Promise<number> {
  const data = await brevoFetch<{ count?: number }>('/contacts', { method: 'GET', params: { limit: 1, ...params } })
  return Number(data.count || 0)
}

/** Iscrizioni dal database (schema iscrizioni), prove interne @miia.it escluse. */
export async function enrollmentCounts(since: Date) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL mancante')
  const sql = neon(process.env.DATABASE_URL)
  const rows = (await sql`
    SELECT
      count(*)::int                                                              AS iniziate,
      count(*) FILTER (WHERE creata_il >= ${since.toISOString()})::int             AS iniziate_periodo,
      count(*) FILTER (WHERE stato = 'bozza')::int                                AS in_bozza,
      count(*) FILTER (WHERE stato IN ('firmata', 'definitiva'))::int             AS iscritti,
      count(*) FILTER (WHERE stato IN ('firmata', 'definitiva')
                         AND firmata_il >= ${since.toISOString()})::int           AS iscritti_periodo
    FROM iscrizioni.iscrizioni
    WHERE email NOT LIKE '%@miia.it'
  `) as Array<Record<string, number>>
  return rows[0]
}

async function loadNextOpenday(now: Date): Promise<Kpi & { prossimo?: NextOpenday }> {
  const eventi = (await loadOpenday()).filter((e) => fase(e.inizio, now) !== 'finito')
  if (!eventi.length) return { value: null, hint: 'nessun open day in calendario' }
  const giorno = romeDay(eventi[0].inizio)
  const stessoGiorno = eventi.filter((e) => romeDay(e.inizio) === giorno)
  // Il sito salva su ogni iscritto la data dell'open day (OPENDAY_DATA, AAAA-MM-GG)
  const iscritti = await brevoCount({ filter: `equals(OPENDAY_DATA,"${giorno}")` })
  const titoli = stessoGiorno.map((e) => e.titolo || e.codice)
  return {
    value: iscritti,
    hint: `${quandoTesto(eventi[0].inizio)}${titoli.length ? ` · ${titoli.join(', ')}` : ''}`,
    prossimo: { quando: quandoTesto(eventi[0].inizio), giorno, titoli, iscritti },
  }
}

export async function loadDashboard(now: Date = new Date()): Promise<DashboardData> {
  const since = daysAgo(PERIOD_DAYS, now)
  const sinceBrevo = since.toISOString()
  const periodo = `ultimi ${PERIOD_DAYS} giorni`

  const enrollments = enrollmentCounts(since)
  // Il database serve a due riquadri: l'errore lo gestiscono loro, qui si evita solo l'avviso "non gestito"
  enrollments.catch(() => undefined)

  const [visite, newsletter, brochure, openday, iniziate, iscritti] = await Promise.all([
    safe(async () => {
      const result = await ga4ActiveUsers(PERIOD_DAYS)
      if (!result) return { value: null, error: 'Google Analytics da collegare' }
      return { value: result.users, hint: `${periodo} · ${result.sessions.toLocaleString('it-IT')} visite` }
    }, 'visite'),
    safe(async () => {
      const [total, recent] = await Promise.all([
        brevoCount({ filter: 'equals(NEWSLETTER,true)' }),
        brevoCount({ filter: 'equals(NEWSLETTER,true)', createdSince: sinceBrevo }),
      ])
      return { value: total, hint: `+${recent} nuovi contatti, ${periodo}` }
    }, 'newsletter'),
    safe(async () => {
      const [total, recent] = await Promise.all([
        brevoCount({ listIds: BROCHURE_LIST_ID }),
        brevoCount({ listIds: BROCHURE_LIST_ID, createdSince: sinceBrevo }),
      ])
      return { value: total, hint: `+${recent} nuovi contatti, ${periodo}` }
    }, 'brochure'),
    safe(() => loadNextOpenday(now), 'openday'),
    safe(async () => {
      const c = await enrollments
      return { value: c.iniziate, hint: `+${c.iniziate_periodo} ${periodo} · ${c.in_bozza} ancora in corso` }
    }, 'iniziate'),
    safe(async () => {
      const c = await enrollments
      return { value: c.iscritti, hint: `+${c.iscritti_periodo} ${periodo} · firmate e definitive` }
    }, 'iscritti'),
  ])

  return { generatedAt: now.toISOString(), visite, newsletter, brochure, openday, iniziate, iscritti }
}
