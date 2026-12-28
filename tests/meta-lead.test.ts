import { createHmac } from 'node:crypto'
import { Readable } from 'node:stream'
import type { NextApiRequest, NextApiResponse } from 'next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@modules/brevo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@modules/brevo')>()
  return { BrevoError: actual.BrevoError, getContact: vi.fn(), upsertContact: vi.fn(), trackEvent: vi.fn() }
})
vi.mock('@modules/openday-details', () => ({
  loadOpendayDetails: vi.fn(async () => ({ OPENDAY_VALIDO: true })),
}))
vi.mock('@modules/openday-accesso', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@modules/openday-accesso')>()),
  loadOpenday: vi.fn(),
}))

import handler from '@pages/api/meta/lead'
import { BrevoError, getContact, trackEvent, upsertContact } from '@modules/brevo'
import { brochureRequest, leadIds, type MetaLead } from '@modules/meta-lead'
import { loadOpenday } from '@modules/openday-accesso'

const SECRET = 'segreto'
const lead = (answers: Record<string, string>): MetaLead => ({
  id: '123',
  created_time: '2027-01-08T10:00:00+0000',
  campaign_name: 'a1_brochure',
  ad_name: 'studi-linea',
  field_data: Object.entries(answers).map(([name, value]) => ({ name, values: [value] })),
})
const ANSWERS = {
  email: 'Prova@Example.com',
  first_name: 'Anna',
  last_name: 'Rossi',
  scopo: 'studio',
  corso: 'interior_primo',
}
const notice = { object: 'page', entry: [{ changes: [{ field: 'leadgen', value: { leadgen_id: '123' } }] }] }

async function call(options: { method?: string; body?: unknown; signature?: string; query?: Record<string, string> }) {
  const body = JSON.stringify(options.body ?? notice)
  const signature = options.signature ?? `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`
  const req = Object.assign(Readable.from([Buffer.from(body)]), {
    method: options.method ?? 'POST',
    query: options.query ?? {},
    headers: { 'x-hub-signature-256': signature },
  })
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
    send(data: unknown) {
      this.body = data
      return this
    },
    setHeader() {
      return this
    },
  }
  await handler(req as unknown as NextApiRequest, res as unknown as NextApiResponse)
  return res
}

const metaAnswers = (data: unknown, ok = true) =>
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, status: ok ? 200 : 400, json: async () => data })))

beforeEach(() => {
  vi.stubEnv('META_APP_SECRET', SECRET)
  vi.stubEnv('META_WEBHOOK_VERIFY_TOKEN', 'verifica')
  vi.stubEnv('META_LEAD_TOKEN', 'token')
  vi.stubEnv('CRM_SOURCE_ATTRIBUTES', 'on')
  vi.mocked(getContact).mockReset().mockRejectedValue(new BrevoError(404, 'Contact not found'))
  vi.mocked(upsertContact).mockReset().mockResolvedValue(undefined as never)
  vi.mocked(trackEvent).mockReset().mockResolvedValue(undefined as never)
  vi.mocked(loadOpenday).mockReset().mockResolvedValue([
    {
      codice: 'openday-interni-27-gennaio-2027',
      titolo: '',
      area: 'interni',
      livello: 'primo',
      inizio: new Date('2027-01-27T20:00:00Z'),
      link: '',
      modulo: '',
    },
  ])
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-08T10:00:00Z'))
  metaAnswers(lead(ANSWERS))
})

describe('avviso di Meta', () => {
  it('risponde alla verifica solo con la chiave giusta', async () => {
    const query = { 'hub.mode': 'subscribe', 'hub.verify_token': 'verifica', 'hub.challenge': '42' }
    expect(await call({ method: 'GET', query })).toMatchObject({ statusCode: 200, body: '42' })
    const wrong = await call({ method: 'GET', query: { ...query, 'hub.verify_token': 'altro' } })
    expect(wrong.statusCode).toBe(403)
  })

  it('rifiuta un avviso senza la firma di Meta', async () => {
    expect((await call({ signature: 'sha256=falsa' })).statusCode).toBe(401)
    vi.stubEnv('META_APP_SECRET', '')
    expect((await call({})).statusCode).toBe(401)
    expect(upsertContact).not.toHaveBeenCalled()
  })

  it('salva il contatto e fa partire l’automazione della brochure', async () => {
    expect((await call({})).statusCode).toBe(200)
    const saved = vi.mocked(upsertContact).mock.calls[0][0]
    expect(saved.email).toBe('prova@example.com')
    expect(saved.listIds).toEqual([15, 25, 32, 26])
    expect(saved.attributes).toMatchObject({
      NOME: 'Anna',
      COGNOME: 'Rossi',
      INTERESSE_CORSO: 1,
      INTERESSE_AREA: ['interior'],
      INTERESSE_SCOPO: ['studio'],
      ORIGINE_SORGENTE: 'meta',
      ULTIMA_CAMPAGNA: 'a1_brochure',
      ORIGINE_CONTATTO_DATA: '2027-01-08',
      OPENDAY_INVITO_DATA: '2027-01-27',
    })
    expect(saved.attributes).not.toHaveProperty('SMS')
    expect(saved.attributes).not.toHaveProperty('CONSENSO_PROFILAZIONE')
    expect(vi.mocked(trackEvent).mock.calls[0][0]).toMatchObject({
      eventName: 'submit_brochure_form',
      email: 'prova@example.com',
      properties: {
        area: 'interior',
        programma: 'primo',
        scopo: 'studio',
        openday_data: '27 gennaio 2027',
        openday_codice: 'openday-interni-27-gennaio-2027',
        openday_agevolato: 'si',
        ultima_sorgente: 'meta',
      },
    })
  })

  it('ignora i contatti di prova di Meta e i moduli senza corso', async () => {
    metaAnswers(lead({ ...ANSWERS, email: '<test lead: dummy data for email>' }))
    expect((await call({})).statusCode).toBe(200)
    metaAnswers(lead({ email: 'a@example.com' }))
    expect((await call({})).statusCode).toBe(200)
    expect(upsertContact).not.toHaveBeenCalled()
  })

  it('chiede a Meta di ripetere se il contatto non si legge o non si salva', async () => {
    metaAnswers({ error: { message: 'permesso mancante' } }, false)
    expect((await call({})).statusCode).toBe(500)
    metaAnswers(lead(ANSWERS))
    vi.mocked(upsertContact).mockRejectedValue(new BrevoError(500, 'giù'))
    expect((await call({})).statusCode).toBe(500)
    expect(trackEvent).not.toHaveBeenCalled()
  })

  it('tiene la richiesta anche se Brevo rifiuta un valore', async () => {
    vi.mocked(upsertContact).mockRejectedValueOnce(new BrevoError(400, 'SMS già associato'))
    expect((await call({})).statusCode).toBe(200)
    expect(vi.mocked(upsertContact).mock.calls[1][0].attributes).toMatchObject({ NOME: 'Anna' })
    expect(trackEvent).toHaveBeenCalledOnce()
  })

  it('manda la brochure anche senza open day', async () => {
    vi.mocked(loadOpenday).mockRejectedValue(new Error('Storyblok'))
    expect((await call({})).statusCode).toBe(200)
    expect(vi.mocked(trackEvent).mock.calls[0][0].properties).not.toHaveProperty('openday')
  })
})

describe('lettura del contatto', () => {
  it('prende solo gli avvisi dei moduli, senza doppioni', () => {
    const change = { field: 'leadgen', value: { leadgen_id: '1' } }
    expect(leadIds({ object: 'page', entry: [{ changes: [change, change, { field: 'feed' }] }] })).toEqual(['1'])
    expect(leadIds({ object: 'user', entry: [{ changes: [change] }] })).toEqual([])
    expect(leadIds(null)).toEqual([])
  })

  it('uno scopo sconosciuto non arriva a Brevo', () => {
    expect(brochureRequest(lead({ ...ANSWERS, scopo: 'boh' }))?.scopo).toBeUndefined()
  })
})
