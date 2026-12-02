import type { NextApiRequest, NextApiResponse } from 'next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Brevo simulato: nessuna chiamata reale.
vi.mock('@modules/brevo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@modules/brevo')>()
  return {
    BrevoError: actual.BrevoError,
    brevoFetch: vi.fn(),
    getContact: vi.fn(),
    upsertContact: vi.fn(),
    trackEvent: vi.fn(),
  }
})
vi.mock('@modules/openday-details', () => ({ loadOpendayDetails: vi.fn(async () => ({})) }))

import handler from '@pages/api/crm'
import { BrevoError, brevoFetch, getContact, trackEvent, upsertContact } from '@modules/brevo'
import { cleanMessage, cleanPage, infoRequestEmail } from '@modules/info-request-email'

function call(body: unknown) {
  const req = { method: 'POST', body } as NextApiRequest
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(data: unknown) {
      this.body = data
      return this
    },
    setHeader() {
      return this
    },
  }
  return handler(req, res as unknown as NextApiResponse).then(() => res)
}

const infoForm = (overrides: Record<string, unknown> = {}) => ({
  contact: {
    email: 'Persona@Example.com',
    listIds: [],
    attributes: { NOME: 'Anna', COGNOME: 'Bianchi', SMS: '333 1234567', MESSAGE: 'Orari del corso?', NEWSLETTER: true },
  },
  event: { event_name: 'submit_info_form', event_properties: {} },
  fields: { email: 'Persona@Example.com', nome: 'Anna', message: 'Orari del corso?\nGrazie', newsletter: true },
  page: '/contatti',
  ...overrides,
})

const sentEmails = () =>
  vi.mocked(brevoFetch).mock.calls.filter(([endpoint]) => endpoint === '/smtp/email').map(([, init]) => init?.body as any)

beforeEach(() => {
  delete process.env.INFO_REQUEST_EMAIL
  vi.mocked(brevoFetch).mockReset().mockResolvedValue(undefined as never)
  vi.mocked(getContact).mockReset().mockRejectedValue(new BrevoError(404, 'Contact not found'))
  vi.mocked(upsertContact).mockReset().mockResolvedValue(undefined as never)
  vi.mocked(trackEvent).mockReset().mockResolvedValue(undefined as never)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('richiesta informazioni: email con dati e messaggio', () => {
  it('invia a info@miia.it nome, cognome, email, telefono, messaggio e pagina', async () => {
    const res = await call(infoForm())
    expect(res.statusCode).toBe(200)
    const [email] = sentEmails()
    expect(email.to).toEqual([{ email: 'info@miia.it' }])
    expect(email.sender.email).toBe('info@miia.it')
    expect(email.replyTo).toEqual({ email: 'persona@example.com', name: 'Anna Bianchi' })
    expect(email.subject).toBe('Richiesta informazioni dal sito: Anna Bianchi')
    expect(email.textContent).toContain('Email: persona@example.com')
    expect(email.textContent).toContain('Telefono: +393331234567')
    expect(email.textContent).toContain('Pagina: https://www.miia.it/contatti')
    expect(email.textContent).toContain('Newsletter: sì')
    expect(email.textContent).toContain('Orari del corso?\nGrazie')
    expect(email.htmlContent).toContain('Orari del corso?\nGrazie')
    expect(trackEvent).toHaveBeenCalledWith(expect.objectContaining({ eventName: 'submit_info_form' }))
  })

  it('il destinatario si cambia con INFO_REQUEST_EMAIL', async () => {
    process.env.INFO_REQUEST_EMAIL = 'segreteria@miia.it'
    await call(infoForm())
    expect(sentEmails()[0].to).toEqual([{ email: 'segreteria@miia.it' }])
  })

  it('il messaggio non viene salvato sul contatto Brevo', async () => {
    await call(infoForm())
    const attributes = vi.mocked(upsertContact).mock.calls[0][0].attributes
    expect(attributes).not.toHaveProperty('MESSAGE')
    expect(attributes).toMatchObject({ NOME: 'Anna', COGNOME: 'Bianchi' })
  })

  it('gli altri moduli non mandano l\'email', async () => {
    await call(infoForm({ event: { event_name: 'submit_brochure_form', event_properties: {} } }))
    await call(infoForm({ event: { event_name: 'submit_form_form', event_properties: {} } }))
    expect(sentEmails()).toHaveLength(0)
  })

  it('bot: nessuna email', async () => {
    await call(infoForm({ fields: { validation: 'x', message: 'spam' } }))
    expect(sentEmails()).toHaveLength(0)
  })

  it('se l\'email non parte, il modulo riceve un errore (il messaggio non si perde in silenzio)', async () => {
    vi.mocked(brevoFetch).mockRejectedValue(new Error('down'))
    const res = await call(infoForm())
    expect(res.statusCode).toBe(502)
    expect(trackEvent).not.toHaveBeenCalled()
  })
})

describe('infoRequestEmail', () => {
  it('scappa l\'HTML scritto nel modulo', () => {
    const { html } = infoRequestEmail({ email: 'a@b.it', nome: '<b>Io</b>', messaggio: '<script>x</script>' })
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<b>Io</b>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('senza nome né messaggio usa l\'email e lo dice', () => {
    const { subject, text } = infoRequestEmail({ email: 'a@b.it' })
    expect(subject).toBe('Richiesta informazioni dal sito: a@b.it')
    expect(text).toContain('(nessun messaggio)')
  })

  it('pagina: solo percorsi del sito', () => {
    expect(cleanPage('/corsi/interior')).toBe('/corsi/interior')
    expect(cleanPage('https://evil.example')).toBe('')
    expect(cleanPage('//evil.example')).toBe('')
    expect(cleanPage(42)).toBe('')
  })

  it('messaggio: tiene gli a capo, toglie i caratteri di controllo, taglia i testi lunghissimi', () => {
    expect(cleanMessage('a\r\nb\u0007\n\n\n\nc')).toBe('a\nb\n\nc')
    expect(cleanMessage('x'.repeat(6000))).toHaveLength(5000)
  })
})
