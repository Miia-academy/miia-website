/**
 * Periodi del cruscotto: i cicli di promozione legati agli open day, o un
 * periodo libero. Tutte le date sono giorni del calendario italiano (AAAA-MM-GG).
 *
 * Un ciclo ruota attorno a un open day (G):
 * - informazione: da circa 8 settimane prima fino a 15 giorni prima
 *   (campagne di traffico e brochure);
 * - conversione open day: le 2 settimane prima, G compreso;
 * - conversione iscrizione: dal giorno dopo fino alla fine del prezzo agevolato (G + 14).
 * Il ciclo dopo parte al più presto il giorno dopo la fine del precedente.
 */

export const CYCLE = {
  informazioneGiorni: 56,
  conversioneOpendayGiorni: 14,
  conversioneIscrizioneGiorni: 14,
} as const

export type PhaseId = 'informazione' | 'conversione_openday' | 'conversione_iscrizione'

export const PHASE_LABELS: Record<PhaseId, string> = {
  informazione: 'Informazione',
  conversione_openday: 'Conversione open day',
  conversione_iscrizione: 'Conversione iscrizione',
}

export interface Phase {
  id: PhaseId
  from: string
  to: string
}

export interface Period {
  kind: 'ciclo' | 'libero'
  /** ciclo: giorno dell'open day; libero: "da_a". */
  id: string
  label: string
  from: string
  to: string
  /** Solo per i cicli: giorno dell'open day e titoli degli eventi di quel giorno. */
  openday?: string
  titoli?: string[]
  phases?: Phase[]
}

export interface OpendayDay {
  day: string
  titoli: string[]
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000)
}

export function isDay(value: unknown): value is string {
  return typeof value === 'string' && DAY_RE.test(value) && !isNaN(Date.parse(`${value}T12:00:00Z`))
}

export function dayText(day: string, withYear = false): string {
  return new Intl.DateTimeFormat('it-IT', {
    day: 'numeric',
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00Z`))
}

/** I cicli, uno per giorno di open day, in ordine di data. */
export function buildCycles(days: OpendayDay[]): Period[] {
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day))
  const cycles: Period[] = []
  for (const { day, titoli } of sorted) {
    const prevEnd = cycles.length ? cycles[cycles.length - 1].to : null
    let from = addDays(day, -CYCLE.informazioneGiorni)
    if (prevEnd && from <= prevEnd) from = addDays(prevEnd, 1)
    const to = addDays(day, CYCLE.conversioneIscrizioneGiorni)
    const convStart = addDays(day, -(CYCLE.conversioneOpendayGiorni - 1))
    const phases: Phase[] = []
    if (from < convStart) phases.push({ id: 'informazione', from, to: addDays(convStart, -1) })
    phases.push({ id: 'conversione_openday', from: from > convStart ? from : convStart, to: day })
    phases.push({ id: 'conversione_iscrizione', from: addDays(day, 1), to })
    cycles.push({
      kind: 'ciclo',
      id: day,
      label: `Open day ${dayText(day, true)}`,
      from,
      to,
      openday: day,
      titoli,
      phases,
    })
  }
  return cycles
}

export function freePeriod(from: string, to: string): Period {
  const [a, b] = from <= to ? [from, to] : [to, from]
  return { kind: 'libero', id: `${a}_${b}`, label: `Dal ${dayText(a, true)} al ${dayText(b, true)}`, from: a, to: b }
}

/** Il ciclo che contiene oggi; altrimenti il prossimo; altrimenti l'ultimo. */
export function defaultCycle(cycles: Period[], today: string): Period | undefined {
  return (
    cycles.find((c) => c.from <= today && today <= c.to) ||
    cycles.find((c) => c.from > today) ||
    cycles[cycles.length - 1]
  )
}

/**
 * Il periodo chiesto nell'indirizzo: ?ciclo=AAAA-MM-GG, oppure ?da=…&a=…,
 * oppure ?giorni=N (ultimi N giorni). Senza niente, il ciclo in corso.
 */
export function pickPeriod(
  query: Record<string, string | string[] | undefined>,
  cycles: Period[],
  today: string
): Period {
  const q = (key: string) => (Array.isArray(query[key]) ? query[key]![0] : query[key]) as string | undefined
  const ciclo = q('ciclo')
  if (ciclo) {
    const found = cycles.find((c) => c.id === ciclo)
    if (found) return found
  }
  const da = q('da')
  const a = q('a')
  if (isDay(da) && isDay(a)) return freePeriod(da, a)
  const giorni = Number(q('giorni'))
  if (Number.isInteger(giorni) && giorni > 0 && giorni <= 730) {
    return { ...freePeriod(addDays(today, -(giorni - 1)), today), label: `Ultimi ${giorni} giorni` }
  }
  return defaultCycle(cycles, today) || { ...freePeriod(addDays(today, -29), today), label: 'Ultimi 30 giorni' }
}

/** Il periodo con cui confrontare: il ciclo prima, o lo stesso numero di giorni subito prima. */
export function previousPeriod(period: Period, cycles: Period[]): Period | undefined {
  if (period.kind === 'ciclo') {
    const i = cycles.findIndex((c) => c.id === period.id)
    return i > 0 ? cycles[i - 1] : undefined
  }
  const length = daysBetween(period.from, period.to) + 1
  const to = addDays(period.from, -1)
  return freePeriod(addDays(to, -(length - 1)), to)
}

/** In che fase del ciclo cade oggi, e quanti giorni mancano alla fine della fase. */
export function currentPhase(period: Period, today: string): { phase: Phase; giorniAllaFine: number } | null {
  const phase = period.phases?.find((p) => p.from <= today && today <= p.to)
  return phase ? { phase, giorniAllaFine: daysBetween(today, phase.to) } : null
}

/** true se il giorno cade nel periodo (estremi compresi). */
export function inPeriod(day: string | null | undefined, period: Pick<Period, 'from' | 'to'>): boolean {
  return !!day && day >= period.from && day <= period.to
}

/** Il periodo come parametri dell'indirizzo, per passarlo da una pagina all'altra. */
export function periodQuery(period: Period): Record<string, string> {
  return period.kind === 'ciclo' ? { ciclo: period.id } : { da: period.from, a: period.to }
}
