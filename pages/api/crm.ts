import type { NextApiRequest, NextApiResponse } from 'next'
import { BrevoError, getContact, upsertContact, trackEvent } from '@modules/brevo'
import {
  isBotSubmission,
  isSourceTrackingEnabled,
  attributionEventProperties,
  normalizeEmail,
  sanitizeAttribution,
  sanitizeAttributes,
  sanitizeConsent,
  sanitizeEventName,
  sanitizeEventProperties,
  sanitizeLists,
  behaviourAttributes,
  isBehaviourTrackingEnabled,
} from '@modules/crm-form'
import { COOKIE_PROFILO, leggiCookie } from '@modules/profilo'
import { EVENTS, pickEventProperties, siNo, sourceEventProperties } from '@modules/brevo-events'
import { loadOpendayDetails, type OpendayDetails } from '@modules/openday-details'
import { domandaIscrizione } from '@modules/openday-domande'
import { romeDate } from '@modules/enrollment/dates'
import { sendCapiEvent } from '@modules/meta-capi'
import { sendInfoRequestEmail } from '@modules/info-request-email'

/**
 * Invio dei moduli pubblici del sito verso Brevo.
 *
 * Accetta solo POST. Non restituisce mai i dati del contatto al browser e non
 * permette di aggiornare un contatto per ID: il contatto è identificato solo
 * dall'email inserita nel modulo, e vengono scritti solo attributi e liste ammessi.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ message: 'Metodo non consentito' })
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const { contact, event, event_id, fields, source, consent, page } = body as {
    event_id?: unknown
    contact?: { email?: unknown; attributes?: unknown; listIds?: unknown }
    event?: { event_name?: unknown; event_properties?: unknown }
    fields?: unknown
    source?: unknown
    consent?: unknown
    page?: unknown
  }

  const email = normalizeEmail(contact?.email)
  if (!email) {
    return res.status(400).json({ message: "L'indirizzo email non è valido" })
  }

  // Bot: rispondiamo come se fosse andato tutto bene, senza scrivere nulla.
  if (isBotSubmission(fields, contact?.attributes)) {
    return res.status(200).json({ success: true })
  }

  try {
    // Lettura lato server, solo per unire i valori a scelta multipla già presenti.
    let existing: Record<string, unknown> = {}
    let returning = false
    try {
      const current = await getContact({ identifier: email })
      existing = (current?.attributes as Record<string, unknown>) || {}
      returning = true
    } catch (error) {
      if (!(error instanceof BrevoError && error.status === 404)) throw error
    }

    const attributes: Record<string, unknown> = sanitizeAttributes(contact?.attributes, existing)
    if (isSourceTrackingEnabled()) {
      Object.assign(attributes, sanitizeAttribution(source, existing))
    }
    const consentAttributes = sanitizeConsent(consent, romeDate())
    Object.assign(attributes, consentAttributes)
    if (isBehaviourTrackingEnabled()) {
      const profiling = consentAttributes.CONSENSO_PROFILAZIONE === true || existing.CONSENSO_PROFILAZIONE === true
      Object.assign(attributes, behaviourAttributes(leggiCookie(req.cookies?.[COOKIE_PROFILO]), profiling))
    }
    // Contatto creato adesso: la data serve alle email (blocco di benvenuto)
    if (!returning) attributes.ORIGINE_CONTATTO_DATA = romeDate()
    const listIds = sanitizeLists(contact?.listIds)
    const eventName = sanitizeEventName(event?.event_name)
    const eventProperties = sanitizeEventProperties(event?.event_properties)
    // Only the server says whether an open day gives the reserved price
    delete eventProperties.openday_agevolato
    let details: OpendayDetails = {}
    // "Cosa vuoi approfondire?" del modulo di iscrizione all'open day (protetto altrove)
    if (eventName === 'submit_openday_form') {
      const raw = (contact?.attributes || {}) as Record<string, unknown>
      const domanda = await domandaIscrizione(raw.OPENDAY_DOMANDA ?? raw.openday_domanda)
      if (domanda) attributes.OPENDAY_DOMANDA = domanda
    }
    // Nuova iscrizione a un open day: la presenza e il ritardo della volta prima non
    // valgono più (li segna di nuovo la pagina miia.it/open-day/accedi).
    if (attributes.OPENDAY_DATA) {
      attributes.OPENDAY_PRESENTE = false
      attributes.OPENDAY_RITARDO = false
      // Date, start, teachers and course of that open day, for the emails
      if (attributes.OPENDAY_CODICE) {
        details = await loadOpendayDetails(attributes.OPENDAY_CODICE)
        Object.assign(attributes, details)
      }
    } else if (eventProperties.openday_codice) {
      // Open day offered by another form (brochure): its date on the contact, so the
      // automations can check it is still to come when they send an email about it
      const at = new Date(String(eventProperties.openday))
      if (!isNaN(at.valueOf())) attributes.OPENDAY_INVITO_DATA = romeDate(at)
      details = await loadOpendayDetails(eventProperties.openday_codice)
    }
    const agevolato = siNo(details.OPENDAY_VALIDO)
    if (agevolato) eventProperties.openday_agevolato = agevolato

    try {
      await upsertContact({ email, attributes, listIds })
    } catch (error) {
      // Se Brevo rifiuta un valore (per esempio un'opzione non prevista in un
      // attributo a scelta multipla), salviamo comunque il contatto con i dati
      // essenziali, così la richiesta non va persa. L'errore resta nei log.
      if (!(error instanceof BrevoError && error.status === 400)) throw error
      console.error('[CRM] Attributi rifiutati da Brevo, salvo i dati essenziali:', error.message)
      const essentials: Record<string, unknown> = {}
      for (const key of ['NOME', 'COGNOME', 'SMS', 'ORIGINE_CONTATTO_DATA', 'CONSENSO_PROFILAZIONE', 'CONSENSO_PROFILAZIONE_DATA', 'CONSENSO_META', 'CONSENSO_META_DATA']) {
        if (attributes[key] !== undefined) essentials[key] = attributes[key]
      }
      await upsertContact({ email, attributes: essentials, listIds })
    }

    // Richiesta informazioni: i dati e il messaggio arrivano subito per email
    // (il messaggio non si salva sul contatto Brevo).
    if (eventName === EVENTS.info) {
      const raw = fields && typeof fields === 'object' ? (fields as Record<string, unknown>) : {}
      await sendInfoRequestEmail({
        email,
        nome: typeof attributes.NOME === 'string' ? attributes.NOME : undefined,
        cognome: typeof attributes.COGNOME === 'string' ? attributes.COGNOME : undefined,
        telefono: typeof attributes.SMS === 'string' ? attributes.SMS : undefined,
        messaggio: (raw.message ?? raw.messaggio) as string | undefined,
        pagina: page as string | undefined,
        newsletter: raw.newsletter === true,
      })
    }

    if (eventName) {
      await trackEvent({
        eventName,
        email,
        // Light event: only the fixed list of properties (see @modules/brevo-events)
        properties: pickEventProperties(eventName, {
          ...eventProperties,
          ...(isSourceTrackingEnabled() ? sourceEventProperties(attributionEventProperties(source)) : {}),
        }),
      })
    }

    // Meta dal server, solo con un consenso dato in questo invio: la casella Meta per
    // email e telefono, i cookie di marketing per i codici del pixel e del clic
    const contatti = consentAttributes.CONSENSO_META === true
    const marketing = consentAttributes.CONSENSO_PROFILAZIONE === true
    if (eventName && (contatti || marketing)) {
      const last = (source as { last?: { click_id?: unknown } } | undefined)?.last
      await sendCapiEvent({
        eventName,
        eventId: event_id,
        email,
        phone: attributes.SMS,
        page,
        course: eventProperties.corso,
        contatti,
        clickId: marketing ? last?.click_id : undefined,
        fbp: marketing ? req.cookies?._fbp : undefined,
        fbc: marketing ? req.cookies?._fbc : undefined,
        userAgent: req.headers?.['user-agent'],
      })
    }

    return res.status(200).json({ success: true, returning })
  } catch (error) {
    console.error('[CRM] Invio modulo non riuscito:', error)
    return res.status(502).json({ message: 'Si è verificato un errore, riprova più tardi' })
  }
}
