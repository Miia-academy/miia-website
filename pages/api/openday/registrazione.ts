import type { NextApiRequest, NextApiResponse } from 'next'
import jwt from 'jsonwebtoken'
import { BrevoError, upsertContact, trackEvent } from '@modules/brevo'
import { getJwtSecret } from '@modules/jwt-secret'
import { loadOpendayDetails } from '@modules/openday-details'
import { EVENTS, pickEventProperties, siNo } from '@modules/brevo-events'

const COOKIE_NAME = 'miia_openday_richiesta'
const COOKIE_MAX_AGE = 30 * 60 // 30 minuti per confermare
// Brevo lists: 16 open day sign-ups, 52 waiting list (area with no open day in the calendar)
const LIST_OPENDAY = 16
const LIST_OPENDAY_WAITLIST = 52
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Area in the email links (interni, moda) → option of the Brevo INTERESSE_AREA attribute
const AREA_OPTIONS: Record<string, string> = { interni: 'interior', interior: 'interior', moda: 'fashion', fashion: 'fashion' }
// Words that can appear in the name or slug of an open day of each area (e.g. "openday-interni-gennaio")
const AREA_KEYWORDS: Record<string, string[]> = { interior: ['interni', 'interior'], fashion: ['moda', 'fashion'] }

// The next open day of the requested area. A known area (interni/interior, moda/fashion)
// matches either word; an unknown value is searched as is. Never falls back to another area.
function findOpendayForArea<T extends { name: string; slug: string }>(events: T[], areaQuery: string): T | undefined {
  const selected = areaQuery.toLowerCase()
  const keywords = AREA_KEYWORDS[AREA_OPTIONS[selected]] || [selected]
  return events.find((ev) => {
    const text = `${ev.name} ${ev.slug}`.toLowerCase()
    return keywords.some((k) => text.includes(k))
  })
}

interface RichiestaOpenday {
  email: string
  area: string
}

function readRichiesta(req: NextApiRequest): RichiestaOpenday | null {
  const token = req.cookies[COOKIE_NAME]
  if (!token) return null
  try {
    const d = jwt.verify(token, getJwtSecret()) as Partial<RichiestaOpenday> & { purpose?: string }
    if (d.purpose !== 'openday' || !d.email) return null
    return { email: d.email, area: d.area || '' }
  } catch {
    return null
  }
}

// GET: il link nelle email. Non iscrive nessuno: ricorda la richiesta in un cookie
// firmato (l'email non viaggia verso la pagina di conferma) e porta alla pagina dove
// la persona conferma con un click.
function handleLink(req: NextApiRequest, res: NextApiResponse) {
  const { email, area } = req.query
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''

  if (!cleanEmail || cleanEmail.length > 254 || !EMAIL_RE.test(cleanEmail)) {
    return res.redirect(302, '/')
  }

  const areaValue = typeof area === 'string' ? area.trim().slice(0, 60) : ''
  const token = jwt.sign({ purpose: 'openday', email: cleanEmail, area: areaValue }, getJwtSecret(), {
    expiresIn: COOKIE_MAX_AGE,
  })

  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}${secure}`
  )

  const target = new URL('/conferma', 'https://miia.it')
  target.searchParams.set('type', 'openday')
  target.searchParams.set('status', 'confirm')
  if (areaValue) target.searchParams.set('area', areaValue)
  return res.redirect(302, target.pathname + target.search)
}

// POST: la persona ha cliccato "Confermo la partecipazione"
async function handleConfirm(req: NextApiRequest, res: NextApiResponse) {
  const richiesta = readRichiesta(req)
  if (!richiesta) {
    return res.status(400).json({ ok: false, message: 'Richiesta scaduta o non valida.' })
  }

  const email = richiesta.email
  const areaQuery = richiesta.area

  try {
    const sbToken = process.env.NEXT_PUBLIC_STORYBLOK_PREVIEW
    if (!sbToken) {
      throw new Error('NEXT_PUBLIC_STORYBLOK_PREVIEW non configurato')
    }

    // Aggiunto filtro content_type=event
    const sbRes = await fetch(
      `https://api.storyblok.com/v2/cdn/stories?token=${sbToken}&per_page=100&content_type=event`
    )

    if (!sbRes.ok) {
      throw new Error(`Storyblok API Error: ${sbRes.status}`)
    }

    const sbData = await sbRes.json()

    const today = new Date()
    const upcomingEvents = (sbData.stories || [])
      .filter((story: any) => story.content?.date)
      .map((story: any) => ({
        name: story.name,
        slug: story.slug,
        date: new Date(story.content.date),
      }))
      .sort((a: any, b: any) => a.date.getTime() - b.date.getTime())
      .filter((ev: any) => ev.date >= today)

    // With an area, only an open day of that area: a person interested in fashion must
    // not end up signed up to an interior design open day. Without an area, the next one.
    const targetEvent = areaQuery ? findOpendayForArea(upcomingEvents, areaQuery) : upcomingEvents[0]

    // No open day for that area yet: the person goes on the waiting list, with the area,
    // to be contacted when a date is set. No open day sign-up and no submit_openday_form.
    if (areaQuery && !targetEvent) {
      const waitArea = AREA_OPTIONS[areaQuery.toLowerCase()]
      const waitAttributes = waitArea ? { INTERESSE_AREA: [waitArea] } : {}
      try {
        await upsertContact({ email, listIds: [LIST_OPENDAY_WAITLIST], attributes: waitAttributes })
      } catch (error) {
        if (!(error instanceof BrevoError && error.status === 400)) throw error
        console.error('[OpenDay Enroll] Attributes rejected by Brevo, list only:', error.message)
        await upsertContact({ email, listIds: [LIST_OPENDAY_WAITLIST], attributes: {} })
      }
      const secureWait = process.env.NODE_ENV === 'production' ? '; Secure' : ''
      res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureWait}`)
      return res.status(200).json({ ok: true, lista_attesa: true })
    }

    let opendayDateStr = ''
    let opendayDataLocale = ''

    if (targetEvent) {
      opendayDateStr = targetEvent.date.toISOString().split('T')[0]
      opendayDataLocale = targetEvent.date.toLocaleDateString('it-IT', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Europe/Rome',
      })
    }

    const attributes: Record<string, unknown> = {}

    if (opendayDateStr) {
      attributes.OPENDAY_DATA = opendayDateStr
      // Codice per miia.it/open-day/accedi; presenza e ritardo dell'open day precedente si azzerano
      if (targetEvent?.slug) attributes.OPENDAY_CODICE = targetEvent.slug
      attributes.OPENDAY_PRESENTE = false
      attributes.OPENDAY_RITARDO = false
      // Date, start, teachers and course of that open day, for the emails
      if (targetEvent?.slug) Object.assign(attributes, await loadOpendayDetails(targetEvent.slug))
    }

    // Event data is also kept on the contact, with the Brevo INTERESSE_AREA options
    const area = AREA_OPTIONS[areaQuery.toLowerCase()]
    if (area) attributes.INTERESSE_AREA = [area]

    try {
      await upsertContact({ email, listIds: [LIST_OPENDAY], attributes })
    } catch (error) {
      // As in /api/crm: if Brevo rejects a value (e.g. an attribute not created yet),
      // the sign-up is kept with the list only. The error stays in the logs.
      if (!(error instanceof BrevoError && error.status === 400)) throw error
      console.error('[OpenDay Enroll] Attributes rejected by Brevo, list only:', error.message)
      await upsertContact({ email, listIds: [LIST_OPENDAY], attributes: {} })
    }

    // Same event as the open day form on the site: light, with the data of this open day
    await trackEvent({
      eventName: EVENTS.openday,
      email,
      properties: pickEventProperties(EVENTS.openday, {
        area: area || areaQuery,
        openday: opendayDateStr,
        openday_data: opendayDataLocale,
        openday_codice: targetEvent?.slug,
        openday_docenti: attributes.OPENDAY_DOCENTI_TESTO as string | undefined,
        openday_agevolato: siNo(attributes.OPENDAY_VALIDO),
      }),
    })

    // La richiesta è usata: il cookie non serve più
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`)

    return res.status(200).json({ ok: true, openday_data: opendayDataLocale })
  } catch (error) {
    console.error('[OpenDay Enroll Error]:', error)
    return res.status(502).json({ ok: false, message: 'Iscrizione non riuscita.' })
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') return handleLink(req, res)
  if (req.method === 'POST') return handleConfirm(req, res)
  return res.status(405).json({ message: 'Method Not Allowed' })
}
