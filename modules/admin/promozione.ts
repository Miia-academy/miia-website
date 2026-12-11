/**
 * Dati della pagina /admin/promozione: spesa per campagna, divisa in push e pull,
 * e per fase del ciclo, con i nuovi contatti arrivati da ogni canale.
 */
import { romeDay } from '@modules/openday-accesso'
import { buildCycles, pickPeriod, PHASE_LABELS, type Period, type PhaseId } from '@modules/admin/periods'
import { opendayDays } from '@modules/admin/dashboard'
import { byChannel, lastUpdates, spendByCampaign, type AdvChannel, type CampaignSpend, type Platform, type SpendTotals } from '@modules/admin/adv'
import { countContacts, loadContacts } from '@modules/admin/contacts'
import { metaConfigured } from '@modules/admin/meta'

export interface PhaseRow {
  id: PhaseId
  label: string
  from: string
  to: string
  spesa: Record<AdvChannel, SpendTotals>
  contatti: Record<AdvChannel, number> | null
}

export interface PromotionData {
  generatedAt: string
  period: Period
  cycles: Array<Pick<Period, 'id' | 'label' | 'from' | 'to'>>
  campagne: CampaignSpend[] | null
  totali: ReturnType<typeof byChannel> | null
  fasi: PhaseRow[]
  ultimi: Partial<Record<Platform, string>>
  meta: boolean
  error?: string
}

export async function loadPromotion(
  query: Record<string, string | string[] | undefined> = {},
  now: Date = new Date()
): Promise<PromotionData> {
  const today = romeDay(now)
  const [days, contacts] = await Promise.all([
    opendayDays().catch(() => []),
    loadContacts(now.getTime()).catch(() => null),
  ])
  const cycles = buildCycles(days)
  const period = pickPeriod(query, cycles, today)
  const base = {
    generatedAt: now.toISOString(),
    period,
    cycles: cycles.slice(-8).reverse().map(({ id, label, from, to }) => ({ id, label, from, to })),
    meta: metaConfigured(),
  }
  try {
    const [campagne, ultimi, ...phaseSpend] = await Promise.all([
      spendByCampaign(period.from, period.to),
      lastUpdates(),
      ...(period.phases || []).map((p) => spendByCampaign(p.from, p.to)),
    ])
    const fasi: PhaseRow[] = (period.phases || []).map((p, i) => {
      const t = byChannel(phaseSpend[i] as CampaignSpend[])
      const c = contacts ? countContacts(contacts, { ...p, kind: 'libero', id: p.id, label: p.id }) : null
      return {
        id: p.id,
        label: PHASE_LABELS[p.id],
        from: p.from,
        to: p.to,
        spesa: { push: t.push, pull: t.pull },
        contatti: c ? { push: c.nuoviPerCanale.push, pull: c.nuoviPerCanale.pull } : null,
      }
    })
    return { ...base, campagne: campagne as CampaignSpend[], totali: byChannel(campagne as CampaignSpend[]), fasi, ultimi: ultimi as PromotionData['ultimi'] }
  } catch (error) {
    const missing = /does not exist/i.test(String((error as Error)?.message))
    if (!missing) console.error('[admin/promozione]', error)
    return { ...base, campagne: null, totali: null, fasi: [], ultimi: {}, error: missing ? 'da collegare' : 'non disponibile' }
  }
}
