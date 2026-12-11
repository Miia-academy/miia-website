import type { NextApiRequest, NextApiResponse } from 'next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@modules/brevo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@modules/brevo')>()
  return { BrevoError: actual.BrevoError, getContact: vi.fn(), upsertContact: vi.fn(), trackEvent: vi.fn() }
})
vi.mock('@modules/openday-details', () => ({ loadOpendayDetails: vi.fn(async () => ({})) }))

import handler from '@pages/api/crm'
import { BrevoError, getContact, upsertContact } from '@modules/brevo'
import { COOKIE_PROFILO, scriviCookie, type Riassunto } from '@modules/profilo'
import { behaviourAttributes, sanitizeAttributes } from '@modules/crm-form'

const SUMMARY: Riassunto = { c: 1, m: 'b:2026-12-01', p: 46, fx: 'caldo', a: 'interni', v: 5, u: '2026-12-10' }

function call(body: unknown, cookies: Record<string, string> = {}) {
  const req = { method: 'POST', body, cookies } as unknown as NextApiRequest
  const res = {
    statusCode: 200,
    status(code: number) {
      this.statusCode = code
      return this
    },
    json() {
      return this
    },
    setHeader() {
      return this
    },
  }
  return handler(req, res as unknown as NextApiResponse)
}

const sent = () => vi.mocked(upsertContact).mock.calls[0][0].attributes as Record<string, unknown>

beforeEach(() => {
  vi.mocked(getContact).mockReset().mockRejectedValue(new BrevoError(404, 'Contact not found'))
  vi.mocked(upsertContact).mockReset().mockResolvedValue(undefined as never)
})

describe('comportamento sul sito verso Brevo', () => {
  it('con l’interruttore e il consenso alla profilazione: fascia, punti, area, visite', async () => {
    vi.stubEnv('CRM_BEHAVIOUR_ATTRIBUTES', 'on')
    await call(
      { contact: { email: 'a@b.it' }, consent: { profilazione: true } },
      { [COOKIE_PROFILO]: scriviCookie(SUMMARY) }
    )
    expect(sent()).toMatchObject({
      SITO_FASCIA: 'caldo',
      SITO_PUNTI: 46,
      SITO_AREA: 'interni',
      SITO_VISITE: 5,
      SITO_ULTIMA_VISITA: '2026-12-10',
    })
  })

  it('basta il consenso già salvato sul contatto', async () => {
    vi.stubEnv('CRM_BEHAVIOUR_ATTRIBUTES', 'on')
    vi.mocked(getContact).mockResolvedValue({ attributes: { CONSENSO_PROFILAZIONE: true } })
    await call({ contact: { email: 'a@b.it' } }, { [COOKIE_PROFILO]: scriviCookie(SUMMARY) })
    expect(sent().SITO_FASCIA).toBe('caldo')
  })

  it('niente senza consenso, senza cookie o con l’interruttore spento', async () => {
    vi.stubEnv('CRM_BEHAVIOUR_ATTRIBUTES', 'on')
    await call({ contact: { email: 'a@b.it' } }, { [COOKIE_PROFILO]: scriviCookie(SUMMARY) })
    expect(sent().SITO_FASCIA).toBeUndefined()
    vi.mocked(upsertContact).mockClear()
    await call({ contact: { email: 'a@b.it' }, consent: { profilazione: true } })
    expect(sent().SITO_FASCIA).toBeUndefined()
    vi.stubEnv('CRM_BEHAVIOUR_ATTRIBUTES', '')
    vi.mocked(upsertContact).mockClear()
    await call(
      { contact: { email: 'a@b.it' }, consent: { profilazione: true } },
      { [COOKIE_PROFILO]: scriviCookie(SUMMARY) }
    )
    expect(sent().SITO_FASCIA).toBeUndefined()
  })

  it('un modulo non può scrivere da solo gli attributi SITO_*', () => {
    expect(sanitizeAttributes({ SITO_FASCIA: 'caldo', SITO_PUNTI: 999, NOME: 'Anna' })).toEqual({ NOME: 'Anna' })
    expect(behaviourAttributes({ ...SUMMARY, a: undefined }, true)).not.toHaveProperty('SITO_AREA')
  })
})
