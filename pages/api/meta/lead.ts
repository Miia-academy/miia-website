import type { NextApiRequest, NextApiResponse } from 'next'
import { BrevoError, getContact, trackEvent, upsertContact } from '@modules/brevo'
import { EVENTS, pickEventProperties, siNo, sourceEventProperties } from '@modules/brevo-events'
import {
  attributionEventProperties,
  isSourceTrackingEnabled,
  normalizeEmail,
  sanitizeAttribution,
  sanitizeAttributes,
  sanitizeLists,
} from '@modules/crm-form'
import { validKey } from '@modules/creatives'
import { romeDate } from '@modules/enrollment/dates'
import { brochureRequest, fetchLead, leadIds, validMetaSignature } from '@modules/meta-lead'
import { loadOpenday, prossimo } from '@modules/openday-accesso'
import { loadOpendayDetails } from '@modules/openday-details'

/**
 * Avviso di Meta quando una persona compila un modulo brochure dentro Instagram o
 * Facebook. Il contatto entra in Brevo come da un modulo del sito: stesse liste,
 * stessi attributi e stesso evento, quindi parte la stessa automazione.
 *
 * Il consenso alla profilazione non si scrive: il modulo Meta non lo chiede.
 *
 * Variabili: META_APP_SECRET (firma), META_WEBHOOK_VERIFY_TOKEN (verifica iniziale),
 * META_LEAD_TOKEN (token con leads_retrieval).
 */
export const config = { api: { bodyParser: false } }

const OPENDAY_AREAS: Record<string, string> = { interior: 'interni', fashion: 'moda' }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    // Verifica dell'indirizzo, una volta sola, quando si collega l'app
    const valid =
      req.query['hub.mode'] === 'subscribe' &&
      validKey(req.query['hub.verify_token'], process.env.META_WEBHOOK_VERIFY_TOKEN || '')
    if (!valid) return res.status(403).json({ message: 'Verifica non riuscita' })
    res.setHeader('Content-Type', 'text/plain')
    return res.status(200).send(String(req.query['hub.challenge'] ?? ''))
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST'])
    return res.status(405).json({ message: 'Metodo non consentito' })
  }

  const body = await rawBody(req)
  if (!validMetaSignature(body, req.headers['x-hub-signature-256'], process.env.META_APP_SECRET || '')) {
    return res.status(401).json({ message: 'Firma non valida' })
  }

  let payload: unknown
  try {
    payload = JSON.parse(body)
  } catch {
    return res.status(400).json({ message: 'Corpo non valido' })
  }

  const results = await Promise.allSettled(leadIds(payload).map(saveLead))
  const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
  for (const { reason } of failed) {
    console.error('[Meta lead] Contatto non salvato:', reason instanceof Error ? reason.message : reason)
  }
  // Con un errore Meta ripete l'avviso più tardi: il contatto non va perso
  return res.status(failed.length ? 500 : 200).json({ received: results.length, failed: failed.length })
}

async function saveLead(id: string): Promise<void> {
  const request = brochureRequest(await fetchLead(id))
  const email = normalizeEmail(request?.email)
  // Moduli senza corso e contatti di prova di Meta, che hanno un'email finta
  if (!request || !email) {
    console.warn(`[Meta lead] ${id} ignorato: ${request ? 'email non valida' : 'il modulo non dichiara il corso'}`)
    return
  }

  let existing: Record<string, unknown> = {}
  let returning = false
  try {
    existing = ((await getContact({ identifier: email }))?.attributes as Record<string, unknown>) || {}
    returning = true
  } catch (error) {
    if (!(error instanceof BrevoError && error.status === 404)) throw error
  }

  const attributes: Record<string, unknown> = sanitizeAttributes(request.attributes, existing)
  if (isSourceTrackingEnabled()) Object.assign(attributes, sanitizeAttribution(request.source, existing))
  if (!returning) attributes.ORIGINE_CONTATTO_DATA = romeDate()

  const openday = await nextOpenday(request.area)
  if (openday.invito) attributes.OPENDAY_INVITO_DATA = openday.invito

  const listIds = sanitizeLists(request.listIds)
  try {
    await upsertContact({ email, attributes, listIds })
  } catch (error) {
    // Un valore rifiutato (per esempio un telefono già di un altro contatto) non
    // deve far perdere la richiesta: restano i dati essenziali
    if (!(error instanceof BrevoError && error.status === 400)) throw error
    console.error('[Meta lead] Attributi rifiutati da Brevo, salvo i dati essenziali:', error.message)
    const { NOME, COGNOME, ORIGINE_CONTATTO_DATA } = attributes
    await upsertContact({ email, attributes: { NOME, COGNOME, ORIGINE_CONTATTO_DATA }, listIds })
  }

  // Per ultimo: se qualcosa prima fallisce, la ripetizione di Meta non manda due email
  await trackEvent({
    eventName: EVENTS.brochure,
    email,
    properties: pickEventProperties(EVENTS.brochure, {
      area: request.area,
      programma: request.programma,
      scopo: request.scopo,
      ...openday.properties,
      ...(isSourceTrackingEnabled() ? sourceEventProperties(attributionEventProperties(request.source)) : {}),
    }),
  })
}

/** Il prossimo open day dell'area, per l'invito nelle email (vuoto se non si riesce a leggerlo). */
async function nextOpenday(area: string): Promise<{ invito?: string; properties: Record<string, unknown> }> {
  try {
    const event = prossimo(await loadOpenday(), OPENDAY_AREAS[area])
    if (!event) return { properties: {} }
    const details = await loadOpendayDetails(event.codice)
    return {
      invito: romeDate(event.inizio),
      properties: {
        openday: event.inizio.toISOString(),
        openday_data: event.inizio.toLocaleDateString('it-IT', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Europe/Rome',
        }),
        openday_codice: event.codice,
        openday_docenti: details.OPENDAY_DOCENTI_TESTO,
        openday_agevolato: siNo(details.OPENDAY_VALIDO),
      },
    }
  } catch (error) {
    console.error('[Meta lead] Open day non letto:', error)
    return { properties: {} }
  }
}

function rawBody(req: NextApiRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}
