/**
 * Spesa Meta (Facebook e Instagram) dalla Marketing API: insight per campagna e
 * per giorno. Servono META_ACCESS_TOKEN (token di un utente di sistema del
 * Business Manager, con ads_read) e META_AD_ACCOUNT_ID (numero dell'account
 * pubblicitario, con o senza "act_").
 */
import type { SpendRow } from '@modules/admin/adv'

export const META_API_VERSION = 'v26.0'
const MAX_PAGES = 50

export function metaConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return !!env.META_ACCESS_TOKEN && !!env.META_AD_ACCOUNT_ID
}

interface InsightRow {
  date_start?: string
  campaign_id?: string
  campaign_name?: string
  objective?: string
  spend?: string
  impressions?: string
  clicks?: string
  actions?: Array<{ action_type?: string; value?: string }>
}

/** Lead e iscrizioni come le conta Meta (pixel o moduli). */
function conversions(actions: InsightRow['actions']): number {
  return (actions || [])
    .filter((a) => /lead|complete_registration|submit_application/.test(a.action_type || ''))
    .reduce((sum, a) => sum + Number(a.value || 0), 0)
}

export function toSpendRows(data: InsightRow[]): SpendRow[] {
  return data
    .filter((r) => r.date_start && r.campaign_id)
    .map((r) => ({
      giorno: r.date_start!,
      piattaforma: 'meta' as const,
      campagna_id: r.campaign_id!,
      campagna: r.campaign_name || '',
      tipo: r.objective || '',
      spesa: Number(r.spend || 0),
      impression: Number(r.impressions || 0),
      clic: Number(r.clicks || 0),
      conversioni: conversions(r.actions),
    }))
}

/** Insight giornalieri per campagna tra due giorni (AAAA-MM-GG). */
export async function fetchMetaSpend(since: string, until: string): Promise<SpendRow[]> {
  const token = process.env.META_ACCESS_TOKEN
  const account = (process.env.META_AD_ACCOUNT_ID || '').replace(/^act_/, '').trim()
  if (!token || !account) throw new Error('META_ACCESS_TOKEN o META_AD_ACCOUNT_ID mancante')

  const params = new URLSearchParams({
    level: 'campaign',
    time_increment: '1',
    fields: 'campaign_id,campaign_name,objective,spend,impressions,clicks,actions',
    time_range: JSON.stringify({ since, until }),
    limit: '500',
    access_token: token,
  })
  let url: string | undefined = `https://graph.facebook.com/${META_API_VERSION}/act_${account}/insights?${params}`
  const all: InsightRow[] = []
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const res = await fetch(url)
    const body = (await res.json().catch(() => ({}))) as {
      data?: InsightRow[]
      paging?: { next?: string }
      error?: { message?: string }
    }
    if (!res.ok) throw new Error(`Meta insights: ${res.status} ${body.error?.message || ''}`)
    all.push(...(body.data || []))
    url = body.paging?.next
  }
  return toSpendRows(all)
}
