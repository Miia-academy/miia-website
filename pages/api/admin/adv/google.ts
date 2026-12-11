import type { NextApiRequest, NextApiResponse } from 'next'
import { cleanRows, saveSpend } from '@modules/admin/adv'
import { sameSecret } from '@modules/admin/secret'

/**
 * Riceve la spesa di Google Ads dallo script che gira dentro Google Ads
 * (scripts/google-ads-script.js), ogni notte. Chiave condivisa: ADV_INGEST_SECRET,
 * nell'intestazione x-miia-key.
 */
export const config = { api: { bodyParser: { sizeLimit: '2mb' } } }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ message: 'Metodo non consentito' })
  }
  if (!sameSecret(req.headers['x-miia-key'], process.env.ADV_INGEST_SECRET)) {
    return res.status(401).json({ message: 'Chiave non valida' })
  }
  const rows = cleanRows((req.body || {}).rows, 'google')
  try {
    const saved = await saveSpend(rows)
    return res.status(200).json({ ok: true, saved })
  } catch (error) {
    console.error('[ADV google] Salvataggio non riuscito:', error)
    return res.status(500).json({ message: 'Salvataggio non riuscito' })
  }
}
