import type { NextApiRequest, NextApiResponse } from 'next'
import jwt from 'jsonwebtoken'
import type { AuthPayload } from '@modules/auth'
import { getJwtSecret } from '@modules/jwt-secret'
import { romeDay } from '@modules/openday-accesso'
import { addDays } from '@modules/admin/periods'
import { saveSpend } from '@modules/admin/adv'
import { fetchMetaSpend, metaConfigured } from '@modules/admin/meta'
import { sameSecret } from '@modules/admin/secret'

/** Giorni riscritti a ogni aggiornamento: Meta assesta i numeri per qualche giorno. */
export const META_SYNC_DAYS = 30

function isAdmin(req: NextApiRequest): boolean {
  const token = req.cookies?.['miia_auth_token']
  if (!token) return false
  try {
    return (jwt.verify(token, getJwtSecret()) as AuthPayload).tipo_utente === 'Admin'
  } catch {
    return false
  }
}

/**
 * Scarica la spesa Meta degli ultimi 30 giorni e la salva.
 * GET: il cron di Vercel (vercel.json), con Authorization: Bearer CRON_SECRET.
 * POST: il pulsante "Aggiorna Meta" della pagina promozione (solo admin).
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const cronSecret = process.env.CRON_SECRET
  const fromCron = req.method === 'GET' && !!cronSecret && sameSecret(req.headers.authorization, `Bearer ${cronSecret}`)
  const fromAdmin = req.method === 'POST' && isAdmin(req)
  if (!fromCron && !fromAdmin) return res.status(401).json({ message: 'Non autorizzato' })
  if (!metaConfigured()) return res.status(503).json({ message: 'Meta non collegato' })

  const today = romeDay(new Date())
  try {
    const rows = await fetchMetaSpend(addDays(today, -(META_SYNC_DAYS - 1)), today)
    const saved = await saveSpend(rows)
    return res.status(200).json({ ok: true, saved })
  } catch (error) {
    console.error('[ADV meta] Aggiornamento non riuscito:', error)
    return res.status(502).json({ message: 'Aggiornamento non riuscito' })
  }
}
