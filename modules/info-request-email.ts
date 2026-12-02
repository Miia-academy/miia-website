/**
 * Email interna per ogni richiesta informazioni del sito (modulo
 * moduli/richiesta-informazioni: pagina /contatti e banner "Contattaci").
 *
 * Parte subito da /api/crm come email transazionale Brevo, verso la casella che
 * risponde alle richieste. "Rispondi" scrive direttamente alla persona.
 */
import { brevoFetch } from '@modules/brevo'

export interface InfoRequest {
  email: string
  nome?: string
  cognome?: string
  telefono?: string
  messaggio?: string
  /** Pagina del sito da cui è partito il modulo (es. /contatti). */
  pagina?: string
  newsletter?: boolean
}

/** Casella che riceve le richieste (default info@miia.it). */
export const INFO_REQUEST_TO = () => process.env.INFO_REQUEST_EMAIL || 'info@miia.it'

const SENDER = { email: 'info@miia.it', name: 'Sito MIIA - richieste informazioni' }
const SITE = 'https://www.miia.it'
const MAX_MESSAGE = 5000

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const clean = (value: unknown, max = 200): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

/** Testo del messaggio: tiene gli a capo, toglie i caratteri di controllo. */
export function cleanMessage(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_MESSAGE)
}

/** Solo un percorso del sito (/contatti, /corsi/interior?x=1), mai un indirizzo esterno. */
export function cleanPage(value: unknown): string {
  if (typeof value !== 'string') return ''
  const page = value.trim()
  if (!page.startsWith('/') || page.startsWith('//')) return ''
  return page.slice(0, 300)
}

export function infoRequestEmail(input: InfoRequest) {
  const nome = [clean(input.nome), clean(input.cognome)].filter(Boolean).join(' ')
  const messaggio = cleanMessage(input.messaggio)
  const pagina = cleanPage(input.pagina)
  const rows: Array<[string, string]> = [
    ['Nome', nome || '-'],
    ['Email', input.email],
    ['Telefono', clean(input.telefono, 40) || '-'],
    ['Pagina', pagina ? `${SITE}${pagina}` : '-'],
    ['Newsletter', input.newsletter ? 'sì, ha chiesto di iscriversi' : 'no'],
  ]

  const subject = `Richiesta informazioni dal sito: ${nome || input.email}`

  const text =
    'Nuova richiesta informazioni dal sito miia.it\n\n' +
    rows.map(([label, value]) => `${label}: ${value}`).join('\n') +
    `\n\nMessaggio:\n${messaggio || '(nessun messaggio)'}\n\n` +
    'Rispondi a questa email per scrivere direttamente alla persona.'

  const cell = 'padding:6px 12px 6px 0;font-size:14px;vertical-align:top;'
  const html = `<!doctype html><html lang="it"><body style="margin:0;padding:24px;background:#F3F3F2;font-family:Arial,Helvetica,sans-serif;color:#1E1E1C">
<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<tr><td>
<p style="margin:0 0 16px;font-size:18px;font-weight:700">Nuova richiesta informazioni dal sito</p>
<table role="presentation" style="border-collapse:collapse;margin:0 0 20px">
${rows
  .map(
    ([label, value]) =>
      `<tr><td style="${cell}color:#5E6362">${esc(label)}</td><td style="${cell}">${esc(value)}</td></tr>`
  )
  .join('\n')}
</table>
<p style="margin:0 0 8px;font-size:14px;color:#5E6362">Messaggio</p>
<div style="margin:0 0 20px;padding:12px 16px;border-left:3px solid #008C45;font-size:15px;line-height:22px;white-space:pre-wrap">${
    messaggio ? esc(messaggio) : '<em>(nessun messaggio)</em>'
  }</div>
<p style="margin:0;font-size:13px;color:#5E6362">Rispondi a questa email per scrivere direttamente alla persona.</p>
</td></tr></table></body></html>`

  return { subject, text, html, replyTo: { email: input.email, ...(nome ? { name: nome } : {}) } }
}

/** Invia l'email della richiesta alla casella delle informazioni. */
export async function sendInfoRequestEmail(input: InfoRequest) {
  const { subject, text, html, replyTo } = infoRequestEmail(input)
  await brevoFetch('/smtp/email', {
    method: 'POST',
    body: {
      sender: SENDER,
      to: [{ email: INFO_REQUEST_TO() }],
      replyTo,
      subject,
      htmlContent: html,
      textContent: text,
      tags: ['richiesta_informazioni'],
    },
  })
}
