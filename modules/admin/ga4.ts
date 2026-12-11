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

/** Utenti attivi e sessioni degli ultimi `days` giorni (oggi compreso). */
export async function ga4ActiveUsers(days: number): Promise<Ga4Totals | null> {
  const c = credentials()
  if (!c) return null
  const token = await accessToken(c.clientEmail, c.privateKey)
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${c.propertyId}:runReport`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dateRanges: [{ startDate: `${days - 1}daysAgo`, endDate: 'today' }],
      metrics: [{ name: 'activeUsers' }, { name: 'sessions' }],
    }),
  })
  const data = (await res.json().catch(() => ({}))) as {
    rows?: Array<{ metricValues?: Array<{ value?: string }> }>
    error?: { message?: string }
  }
  if (!res.ok) throw new Error(`GA4 runReport: ${res.status} ${data.error?.message || ''}`)
  const values = data.rows?.[0]?.metricValues || []
  return { users: Number(values[0]?.value || 0), sessions: Number(values[1]?.value || 0) }
}
