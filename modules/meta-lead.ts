import { createHmac, timingSafeEqual } from 'node:crypto'
import { META_API_VERSION } from '@modules/admin/meta'
import { interestCourse } from '@modules/brevo-attributes'

/**
 * Contatti lasciati nei moduli dentro Instagram e Facebook (Meta "lead ads").
 *
 * Meta avvisa il sito a ogni invio con il solo codice del contatto; i dati si
 * leggono poi dalle API. Il corso non sta nel codice: ogni modulo Meta lo dichiara
 * nei "parametri di monitoraggio" (corso = interior_primo). Un modulo senza corso
 * non è una richiesta di brochure e viene ignorato.
 */

/** Firma di Meta (X-Hub-Signature-256) sul corpo dell'avviso, con la chiave segreta dell'app. */
export function validMetaSignature(body: string, signature: unknown, secret: string): boolean {
  if (!secret || typeof signature !== 'string') return false
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`)
  const actual = Buffer.from(signature)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Codici dei contatti nuovi in un avviso (Meta può raggrupparne più di uno). */
export function leadIds(payload: unknown): string[] {
  const { object, entry } = (payload || {}) as { object?: unknown; entry?: unknown }
  if (object !== 'page' || !Array.isArray(entry)) return []
  const ids = entry
    .flatMap((e) => (Array.isArray(e?.changes) ? e.changes : []))
    .filter((change) => change?.field === 'leadgen')
    .map((change) => String(change?.value?.leadgen_id ?? ''))
    .filter((id) => /^\d+$/.test(id))
  return Array.from(new Set(ids))
}

export interface MetaLead {
  id: string
  created_time?: string
  campaign_name?: string
  ad_name?: string
  field_data?: Array<{ name?: string; values?: unknown[] }>
}

export async function fetchLead(id: string): Promise<MetaLead> {
  const token = process.env.META_LEAD_TOKEN || process.env.META_ACCESS_TOKEN
  if (!token) throw new Error('META_LEAD_TOKEN mancante')
  const fields = 'id,created_time,campaign_name,ad_name,field_data'
  const response = await fetch(`https://graph.facebook.com/${META_API_VERSION}/${id}?fields=${fields}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(`Meta ${response.status}: ${data?.error?.message || 'lettura del contatto non riuscita'}`)
  return data
}

const PURPOSES = ['lavoro', 'aggiornamento', 'studio', 'interesse', 'altro']

// Liste Brevo di chi chiede una brochure, le stesse dei moduli del sito
const BROCHURE_LISTS = [15, 25]
const COURSE_LISTS: Record<string, number[]> = {
  interior_primo: [32, 26],
  interior_secondo: [32, 35],
  fashion_primo: [31],
  fashion_secondo: [31],
}

export interface BrochureRequest {
  email: unknown
  attributes: Record<string, unknown>
  listIds: number[]
  area: string
  programma: string
  scopo?: string
  source: { last: Record<string, string> }
}

/** Il contatto di Meta come richiesta di brochure, oppure null se il modulo non dichiara il corso. */
export function brochureRequest(lead: MetaLead): BrochureRequest | null {
  const answers: Record<string, string> = {}
  for (const { name, values } of lead.field_data || []) {
    const value = values?.[0]
    if (name && value !== undefined && value !== null) answers[name.toLowerCase()] = String(value).trim()
  }
  const course = interestCourse(answers.corso)
  if (!course) return null
  const [area, programma] = course.split('_')
  const scopo = PURPOSES.find((purpose) => purpose === answers.scopo?.toLowerCase())

  const touch: Record<string, string> = {
    // Come negli indirizzi degli annunci (utm_source=meta&utm_medium=paid_social)
    source: 'meta',
    medium: 'paid_social',
    landing: 'modulo Meta',
  }
  if (lead.campaign_name) touch.campaign = lead.campaign_name
  if (lead.ad_name) touch.content = lead.ad_name
  if (lead.created_time) touch.date = lead.created_time

  return {
    email: answers.email,
    attributes: {
      NOME: answers.first_name,
      COGNOME: answers.last_name,
      SMS: answers.phone_number,
      INTERESSE_CORSO: course,
      ...(scopo ? { INTERESSE_SCOPO: [scopo] } : {}),
    },
    listIds: [...BROCHURE_LISTS, ...COURSE_LISTS[course]],
    area,
    programma,
    scopo,
    source: { last: touch },
  }
}
