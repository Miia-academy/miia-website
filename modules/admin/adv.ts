/**
 * Spesa pubblicitaria (tabella promozione.spesa, vedi adv-schema.sql).
 *
 * Push = siamo noi a proporci: Meta, e su Google le campagne che non sono di
 * ricerca (Performance Max, Display, YouTube...). Pull = la persona cerca: le
 * campagne di ricerca di Google.
 */
import { neon } from '@neondatabase/serverless'

export type Platform = 'google' | 'meta'
export type AdvChannel = 'push' | 'pull'

export interface SpendRow {
  giorno: string
  piattaforma: Platform
  campagna_id: string
  campagna: string
  tipo: string
  spesa: number
  impression: number
  clic: number
  conversioni: number
}

export interface SpendTotals {
  spesa: number
  impression: number
  clic: number
  conversioni: number
}

export interface CampaignSpend extends SpendTotals {
  piattaforma: Platform
  canale: AdvChannel
  campagna_id: string
  campagna: string
  tipo: string
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const MAX_ROWS = 5000

function sql() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL mancante')
  return neon(process.env.DATABASE_URL)
}

export function advChannel(piattaforma: Platform, tipo: string): AdvChannel {
  return piattaforma === 'google' && /^SEARCH$/i.test(tipo.trim()) ? 'pull' : 'push'
}

const amount = (v: unknown, decimals = 2) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(decimals)) : null
}
const text = (v: unknown, max: number) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '')

/** Controlla le righe arrivate da una piattaforma; scarta quelle non valide. */
export function cleanRows(raw: unknown, piattaforma: Platform): SpendRow[] {
  if (!Array.isArray(raw)) return []
  const rows: SpendRow[] = []
  for (const r of raw.slice(0, MAX_ROWS)) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const giorno = text(o.giorno, 10)
    const campagna_id = text(o.campagna_id, 64)
    const spesa = amount(o.spesa)
    if (!DAY.test(giorno) || !campagna_id || spesa === null) continue
    rows.push({
      giorno,
      piattaforma,
      campagna_id,
      campagna: text(o.campagna, 255),
      tipo: text(o.tipo, 64),
      spesa,
      impression: amount(o.impression, 0) ?? 0,
      clic: amount(o.clic, 0) ?? 0,
      conversioni: amount(o.conversioni) ?? 0,
    })
  }
  return rows
}

/** Scrive (o riscrive) le righe: una per giorno, piattaforma e campagna. */
export async function saveSpend(rows: SpendRow[]): Promise<number> {
  if (!rows.length) return 0
  const col = <K extends keyof SpendRow>(k: K) => rows.map((r) => r[k])
  await sql()`
    INSERT INTO promozione.spesa (giorno, piattaforma, campagna_id, campagna, tipo, spesa, impression, clic, conversioni)
    SELECT * FROM unnest(
      ${col('giorno')}::date[], ${col('piattaforma')}::text[], ${col('campagna_id')}::text[],
      ${col('campagna')}::text[], ${col('tipo')}::text[], ${col('spesa')}::numeric[],
      ${col('impression')}::integer[], ${col('clic')}::integer[], ${col('conversioni')}::numeric[]
    )
    ON CONFLICT (giorno, piattaforma, campagna_id) DO UPDATE SET
      campagna = EXCLUDED.campagna, tipo = EXCLUDED.tipo, spesa = EXCLUDED.spesa,
      impression = EXCLUDED.impression, clic = EXCLUDED.clic, conversioni = EXCLUDED.conversioni,
      aggiornata_il = now()
  `
  return rows.length
}

/** Spesa per campagna tra due giorni (estremi compresi). */
export async function spendByCampaign(from: string, to: string): Promise<CampaignSpend[]> {
  const rows = (await sql()`
    SELECT piattaforma, campagna_id, max(campagna) AS campagna, max(tipo) AS tipo,
           sum(spesa)::float AS spesa, sum(impression)::int AS impression,
           sum(clic)::int AS clic, sum(conversioni)::float AS conversioni
    FROM promozione.spesa
    WHERE giorno BETWEEN ${from}::date AND ${to}::date
    GROUP BY piattaforma, campagna_id
    ORDER BY spesa DESC
  `) as Array<Omit<CampaignSpend, 'canale'>>
  return rows.map((r) => ({ ...r, canale: advChannel(r.piattaforma, r.tipo) }))
}

/** Ultimo aggiornamento per piattaforma, per dire se i dati sono freschi. */
export async function lastUpdates(): Promise<Partial<Record<Platform, string>>> {
  const rows = (await sql()`
    SELECT piattaforma, max(aggiornata_il)::text AS ultimo FROM promozione.spesa GROUP BY piattaforma
  `) as Array<{ piattaforma: Platform; ultimo: string }>
  return Object.fromEntries(rows.map((r) => [r.piattaforma, r.ultimo]))
}

export function sumSpend(rows: SpendTotals[]): SpendTotals {
  const t = rows.reduce(
    (acc, r) => ({
      spesa: acc.spesa + r.spesa,
      impression: acc.impression + r.impression,
      clic: acc.clic + r.clic,
      conversioni: acc.conversioni + r.conversioni,
    }),
    { spesa: 0, impression: 0, clic: 0, conversioni: 0 }
  )
  return { ...t, spesa: Number(t.spesa.toFixed(2)) }
}

/** Totali push e pull di un periodo. */
export function byChannel(campaigns: CampaignSpend[]): Record<AdvChannel, SpendTotals> & { totale: SpendTotals } {
  return {
    push: sumSpend(campaigns.filter((c) => c.canale === 'push')),
    pull: sumSpend(campaigns.filter((c) => c.canale === 'pull')),
    totale: sumSpend(campaigns),
  }
}
