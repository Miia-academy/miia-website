/**
 * Visitatori del sito da Google Analytics 4 (Data API), letti dal server con un
 * account di servizio Google. Senza GA4_PROPERTY_ID restituisce null e il
 * cruscotto mostra "da collegare".
 *
 * Account: GA4_CLIENT_EMAIL / GA4_PRIVATE_KEY, altrimenti quello dell'archivio
 * file (GCS_CLIENT_EMAIL / GCS_PRIVATE_KEY). Va aggiunto come "Visualizzatore"
 * nella proprietà GA4 (Amministrazione → Gestione accessi alla proprietà).
 */
import jwt from 'jsonwebtoken'

const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'

export interface Ga4Totals {
  users: number
  sessions: number
}

function credentials(env: Record<string, string | undefined> = process.env) {
  const propertyId = (env.GA4_PROPERTY_ID || '').replace(/^properties\//, '').trim()
  const clientEmail = env.GA4_CLIENT_EMAIL || env.GCS_CLIENT_EMAIL
  const privateKey = (env.GA4_PRIVATE_KEY || env.GCS_PRIVATE_KEY)?.replace(/\\n/g, '\n')
  if (!propertyId || !clientEmail || !privateKey) return null
  return { propertyId, clientEmail, privateKey }
}

async function accessToken(clientEmail: string, privateKey: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const assertion = jwt.sign(
    { iss: clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 },
    privateKey,
    { algorithm: 'RS256' }
  )
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  })
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string }
  if (!res.ok || !data.access_token) throw new Error(`Google token: ${res.status} ${data.error || ''}`)
  return data.access_token
}

type ReportRow = { dimensionValues?: Array<{ value?: string }>; metricValues?: Array<{ value?: string }> }

async function runReport(c: NonNullable<ReturnType<typeof credentials>>, token: string, body: object): Promise<ReportRow[]> {
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${c.propertyId}:runReport`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as { rows?: ReportRow[]; error?: { message?: string } }
  if (!res.ok) throw new Error(`GA4 runReport: ${res.status} ${data.error?.message || ''}`)
  return data.rows || []
}

const metric = (row: ReportRow | undefined, i: number) => Number(row?.metricValues?.[i]?.value || 0)
const dimension = (row: ReportRow, i: number) => row.dimensionValues?.[i]?.value || ''

/** Utenti attivi e sessioni tra due giorni (AAAA-MM-GG, estremi compresi). */
export async function ga4ActiveUsers(from: string, to: string): Promise<Ga4Totals | null> {
  const c = credentials()
  if (!c) return null
  const token = await accessToken(c.clientEmail, c.privateKey)
  const rows = await runReport(c, token, {
    dateRanges: [{ startDate: from, endDate: to }],
    metrics: [{ name: 'activeUsers' }, { name: 'sessions' }],
  })
  return { users: metric(rows[0], 0), sessions: metric(rows[0], 1) }
}

export interface Ga4Site {
  sorgenti: Array<{ sorgente: string; mezzo: string; sessioni: number }>
  pagine: Array<{ percorso: string; visualizzazioni: number; utenti: number }>
}

/** Da dove arrivano le sessioni e le 10 pagine più viste, senza l'area /admin. */
export async function ga4Site(from: string, to: string): Promise<Ga4Site | null> {
  const c = credentials()
  if (!c) return null
  const token = await accessToken(c.clientEmail, c.privateKey)
  const dateRanges = [{ startDate: from, endDate: to }]
  const notAdmin = {
    notExpression: { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: '/admin' } } },
  }
  const [sources, pages] = await Promise.all([
    runReport(c, token, {
      dateRanges,
      dimensions: [{ name: 'sessionSource' }, { name: 'sessionMedium' }],
      metrics: [{ name: 'sessions' }],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 1000,
    }),
    runReport(c, token, {
      dateRanges,
      dimensions: [{ name: 'pagePath' }],
      metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
      dimensionFilter: notAdmin,
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: 10,
    }),
  ])
  return {
    sorgenti: sources.map((r) => ({ sorgente: dimension(r, 0), mezzo: dimension(r, 1), sessioni: metric(r, 0) })),
    pagine: pages.map((r) => ({ percorso: dimension(r, 0), visualizzazioni: metric(r, 0), utenti: metric(r, 1) })),
  }
}
