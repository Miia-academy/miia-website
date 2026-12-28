import type { NextApiRequest, NextApiResponse } from 'next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Brevo simulato: nessuna chiamata reale, registriamo solo cosa verrebbe inviato.
vi.mock('@modules/brevo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@modules/brevo')>()
  return {
    BrevoError: actual.BrevoError,
    getContact: vi.fn(),
    upsertContact: vi.fn(),
    trackEvent: vi.fn(),
  }
})

// Open day details (OD_*, PREZZO_*) are tested in openday-details.test.ts
vi.mock('@modules/openday-details', () => ({ loadOpendayDetails: vi.fn(async () => ({})) }))

vi.mock('@modules/meta-capi', () => ({ sendCapiEvent: vi.fn(async () => true) }))

import handler from '@pages/api/crm'
import { sendCapiEvent } from '@modules/meta-capi'
import { BrevoError, getContact, trackEvent, upsertContact } from '@modules/brevo'
import { loadOpendayDetails } from '@modules/openday-details'

const TEST_EMAIL = 'test+gtm@miia.it'

function call(body: unknown, method = 'POST') {
  const req = { method, body } as NextApiRequest
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    headers: {} as Record<string, unknown>,
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(data: unknown) {
      this.body = data
      return this
    },
    setHeader(name: string, value: unknown) {
      this.headers[name] = value
      return this
    },
  }
  return handler(req, res as unknown as NextApiResponse).then(() => res)
}

const newContact = () =>
  vi.mocked(getContact).mockRejectedValue(new BrevoError(404, 'Contact not found'))

beforeEach(() => {
  vi.mocked(getContact).mockReset()
  vi.mocked(upsertContact).mockReset().mockResolvedValue(undefined as never)
  vi.mocked(trackEvent).mockReset().mockResolvedValue(undefined as never)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-27T23:30:00Z'))
})

// Data italiana del momento simulato (in UTC è ancora il 27)
const OGGI = '2026-10-28'

describe('/api/crm', () => {
  it('accetta solo POST', async () => {
    const res = await call({}, 'GET')
    expect(res.statusCode).toBe(405)
    expect(res.headers.Allow).toEqual(['POST'])
    expect(getContact).not.toHaveBeenCalled()
  })

  it('rifiuta un modulo senza email valida', async () => {
    const res = await call({ contact: { email: 'non-valida' } })
    expect(res.statusCode).toBe(400)
    expect(upsertContact).not.toHaveBeenCalled()
  })

  it('nuovo contatto: salva attributi e liste ammessi e registra l\'evento', async () => {
    newContact()
    const res = await call({
      contact: {
        email: ' Test+GTM@miia.it ',
        attributes: { NOME: 'Prova', SMS: '333 1234567', TIPO_UTENTE: 'Admin' },
        listIds: [15, 42],
      },
      event: { event_name: 'submit_openday_form', event_properties: { corso: 'Interior' } },
    })

    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ success: true, returning: false })
    expect(upsertContact).toHaveBeenCalledOnce()
    expect(upsertContact).toHaveBeenCalledWith({
      email: TEST_EMAIL,
      attributes: { NOME: 'Prova', SMS: '+393331234567', ORIGINE_CONTATTO_DATA: OGGI },
      listIds: [15],
    })
    expect(trackEvent).toHaveBeenCalledWith({
      eventName: 'submit_openday_form',
      email: TEST_EMAIL,
      properties: { corso: 'Interior' },
    })
  })

  it('evento leggero: solo le proprietà dell’elenco fisso', async () => {
    newContact()
    await call({
      contact: { email: TEST_EMAIL },
      event: {
        event_name: 'submit_brochure_form',
        event_properties: { area: 'interior', programma: 'primo', finalita: 'lavoro', sede: 'treviso', messaggio: 'ciao' },
      },
    })
    expect(vi.mocked(trackEvent).mock.calls[0][0].properties).toEqual({ area: 'interior', programma: 'primo' })
  })

  it('nomi vecchi senza _form non partono più', async () => {
    newContact()
    await call({ contact: { email: TEST_EMAIL }, event: { event_name: 'submit_download' } })
    expect(trackEvent).not.toHaveBeenCalled()
  })

  it('contatto già in Brevo: unisce le scelte multiple e risponde returning', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: { CORSI: ['Moda'] } } as never)
    const res = await call({
      contact: { email: TEST_EMAIL, attributes: { CORSI: ['Interior'] } },
    })

    expect(res.body).toEqual({ success: true, returning: true })
    expect(vi.mocked(upsertContact).mock.calls[0][0].attributes).toEqual({
      CORSI: ['Moda', 'Interior'],
    })
  })

  it('iscrizione a un open day: salva il codice e azzera presenza e ritardo precedenti', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: { OPENDAY_PRESENTE: true } } as never)
    await call({
      contact: {
        email: TEST_EMAIL,
        attributes: { OPENDAY_DATA: '2026-11-16T20:00:00.000Z', OPENDAY_CODICE: 'openday-interni-novembre', OPENDAY_PRESENTE: true },
      },
    })
    expect(vi.mocked(upsertContact).mock.calls[0][0].attributes).toEqual({
      OPENDAY_DATA: '2026-11-16T20:00:00.000Z',
      OPENDAY_CODICE: 'openday-interni-novembre',
      OPENDAY_PRESENTE: false,
      OPENDAY_RITARDO: false,
    })
  })

  it('open day sign-up: adds the details of that open day from Storyblok', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: {} } as never)
    vi.mocked(loadOpendayDetails).mockResolvedValueOnce({ OPENDAY_VALIDO: true, OPENDAY_PARTENZA_TESTO: 'marzo 2027', INTERESSE_CORSO: 1 })
    await call({
      contact: {
        email: TEST_EMAIL,
        attributes: { OPENDAY_DATA: '2026-11-16T20:00:00.000Z', OPENDAY_CODICE: 'openday-interni-novembre', OPENDAY_VALIDO: false },
      },
    })
    expect(loadOpendayDetails).toHaveBeenCalledWith('openday-interni-novembre')
    expect(vi.mocked(upsertContact).mock.calls[0][0].attributes).toMatchObject({ OPENDAY_VALIDO: true, OPENDAY_PARTENZA_TESTO: 'marzo 2027', INTERESSE_CORSO: 1 })
  })

  it('open day sign-up: the event says whether it gives the reserved price', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: {} } as never)
    vi.mocked(loadOpendayDetails).mockResolvedValueOnce({ OPENDAY_VALIDO: true })
    await call({
      contact: { email: TEST_EMAIL, attributes: { OPENDAY_DATA: '2026-11-16T20:00:00.000Z', OPENDAY_CODICE: 'openday-interni-novembre' } },
      event: { event_name: 'submit_openday_form', event_properties: { openday_codice: 'openday-interni-novembre' } },
    })
    expect(vi.mocked(trackEvent).mock.calls[0][0].properties).toMatchObject({ openday_agevolato: 'si' })
  })

  it('brochure: date of the open day offered on the contact, reserved price in the event', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: {} } as never)
    vi.mocked(loadOpendayDetails).mockClear().mockResolvedValueOnce({ OPENDAY_VALIDO: false, OPENDAY_DATA_TESTO: 'x' })
    await call({
      contact: { email: TEST_EMAIL, attributes: { NOME: 'Anna' } },
      event: {
        event_name: 'submit_brochure_form',
        event_properties: {
          area: 'interior',
          openday: '2026-11-16T20:00:00.000Z',
          openday_data: '16 novembre 2026',
          openday_codice: 'openday-interni-novembre',
          openday_agevolato: true,
        },
      },
    })
    expect(loadOpendayDetails).toHaveBeenCalledWith('openday-interni-novembre')
    const attributes = vi.mocked(upsertContact).mock.calls[0][0].attributes
    expect(attributes).toMatchObject({ OPENDAY_INVITO_DATA: '2026-11-16' })
    // Not signed up: no open day data or texts on the contact
    expect(attributes).not.toHaveProperty('OPENDAY_DATA')
    expect(attributes).not.toHaveProperty('OPENDAY_DATA_TESTO')
    // The value sent by the browser is ignored: the server's one wins
    expect(vi.mocked(trackEvent).mock.calls[0][0].properties).toMatchObject({ openday_agevolato: 'no' })
  })

  it('il browser non può scrivere OPENDAY_INVITO_DATA né openday_agevolato', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: {} } as never)
    await call({
      contact: { email: TEST_EMAIL, attributes: { OPENDAY_INVITO_DATA: '2030-01-01' } },
      event: { event_name: 'submit_brochure_form', event_properties: { openday_agevolato: true } },
    })
    expect(vi.mocked(upsertContact).mock.calls[0][0].attributes).not.toHaveProperty('OPENDAY_INVITO_DATA')
    expect(vi.mocked(trackEvent).mock.calls[0][0].properties).not.toHaveProperty('openday_agevolato')
  })

  it('other forms do not load open day details', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: {} } as never)
    vi.mocked(loadOpendayDetails).mockClear()
    await call({ contact: { email: TEST_EMAIL, attributes: { NOME: 'Anna' } } })
    expect(loadOpendayDetails).not.toHaveBeenCalled()
  })

  it('non restituisce mai i dati del contatto al browser', async () => {
    vi.mocked(getContact).mockResolvedValue({
      email: TEST_EMAIL,
      attributes: { NOME: 'Segreto', SMS: '+393331234567' },
    } as never)
    const res = await call({ contact: { email: TEST_EMAIL } })
    expect(JSON.stringify(res.body)).not.toContain('Segreto')
    expect(JSON.stringify(res.body)).not.toContain('+39333')
  })

  it('bot (campo nascosto compilato): risponde ok ma non scrive nulla', async () => {
    const res = await call({
      contact: { email: TEST_EMAIL, attributes: { NOME: 'Bot' } },
      fields: { validation: 'compilato' },
    })
    expect(res.statusCode).toBe(200)
    expect(getContact).not.toHaveBeenCalled()
    expect(upsertContact).not.toHaveBeenCalled()
    expect(trackEvent).not.toHaveBeenCalled()
  })

  it('evento con nome non ammesso: salva il contatto ma non registra l\'evento', async () => {
    newContact()
    await call({ contact: { email: TEST_EMAIL }, event: { event_name: 'delete_all' } })
    expect(upsertContact).toHaveBeenCalledOnce()
    expect(trackEvent).not.toHaveBeenCalled()
  })

  it('se Brevo rifiuta un attributo, salva comunque nome, cognome e telefono', async () => {
    newContact()
    vi.mocked(upsertContact)
      .mockRejectedValueOnce(new BrevoError(400, 'Invalid attribute value'))
      .mockResolvedValueOnce(undefined as never)

    const res = await call({
      contact: {
        email: TEST_EMAIL,
        attributes: { NOME: 'Prova', COGNOME: 'Test', SMS: '3331234567', CORSI: ['Inesistente'] },
        listIds: [16],
      },
    })

    expect(res.statusCode).toBe(200)
    expect(upsertContact).toHaveBeenCalledTimes(2)
    expect(vi.mocked(upsertContact).mock.calls[1][0]).toEqual({
      email: TEST_EMAIL,
      attributes: { NOME: 'Prova', COGNOME: 'Test', SMS: '+393331234567', ORIGINE_CONTATTO_DATA: OGGI },
      listIds: [16],
    })
  })

  it('data di creazione: solo per il contatto nuovo, mai dal modulo', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: { NOME: 'Prova' } } as never)
    await call({ contact: { email: TEST_EMAIL, attributes: { NOME: 'Prova', ORIGINE_CONTATTO_DATA: '2020-01-01' } } })
    expect(vi.mocked(upsertContact).mock.calls[0][0].attributes).toEqual({ NOME: 'Prova' })

    newContact()
    await call({ contact: { email: TEST_EMAIL, attributes: { ORIGINE_CONTATTO_DATA: '2020-01-01' } } })
    expect(vi.mocked(upsertContact).mock.calls[1][0].attributes).toEqual({ ORIGINE_CONTATTO_DATA: OGGI })
  })

  it('consenso profilazione dato: salva sì e data di oggi sul contatto', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: { NOME: 'Prova' } } as never)
    await call({ contact: { email: TEST_EMAIL, attributes: { NOME: 'Prova' } }, consent: { profilazione: true } })
    expect(vi.mocked(upsertContact).mock.calls[0][0].attributes).toEqual({
      NOME: 'Prova',
      CONSENSO_PROFILAZIONE: true,
      CONSENSO_PROFILAZIONE_DATA: OGGI,
    })
  })

  it('consenso profilazione non dato: non scrive mai "no" né tocca la data', async () => {
    vi.mocked(getContact).mockResolvedValue({
      attributes: { CONSENSO_PROFILAZIONE: true, CONSENSO_PROFILAZIONE_DATA: '2026-10-01' },
    } as never)
    for (const consent of [undefined, {}, { profilazione: false }, { profilazione: 'true' }, 'si']) {
      await call({ contact: { email: TEST_EMAIL, attributes: { NOME: 'Prova' } }, consent })
    }
    for (const [args] of vi.mocked(upsertContact).mock.calls) {
      expect(args.attributes).toEqual({ NOME: 'Prova' })
    }
  })

  it('il browser non può scrivere il consenso come attributo del modulo', async () => {
    vi.mocked(getContact).mockResolvedValue({ attributes: {} } as never)
    await call({
      contact: {
        email: TEST_EMAIL,
        attributes: { NOME: 'Prova', CONSENSO_PROFILAZIONE: false, CONSENSO_PROFILAZIONE_DATA: '2020-01-01' },
      },
    })
    expect(vi.mocked(upsertContact).mock.calls[0][0].attributes).toEqual({ NOME: 'Prova' })
  })

  it('se Brevo rifiuta un attributo, il consenso resta tra i dati essenziali', async () => {
    newContact()
    vi.mocked(upsertContact)
      .mockRejectedValueOnce(new BrevoError(400, 'Invalid value'))
      .mockResolvedValueOnce(undefined as never)
    await call({ contact: { email: TEST_EMAIL, attributes: { NOME: 'Prova', CORSI: ['X'] } }, consent: { profilazione: true } })
    expect(vi.mocked(upsertContact).mock.calls[1][0].attributes).toEqual({
      NOME: 'Prova',
      ORIGINE_CONTATTO_DATA: OGGI,
      CONSENSO_PROFILAZIONE: true,
      CONSENSO_PROFILAZIONE_DATA: OGGI,
    })
  })

  it('se Brevo non risponde, il modulo riceve un errore generico', async () => {
    vi.mocked(getContact).mockRejectedValue(new BrevoError(500, 'Internal error'))
    const res = await call({ contact: { email: TEST_EMAIL } })
    expect(res.statusCode).toBe(502)
    expect(upsertContact).not.toHaveBeenCalled()
  })

  describe('provenienza', () => {
    const source = {
      first: { source: 'google', medium: 'cpc', campaign: 'openday', date: '2026-10-01T10:00:00Z' },
      last: { source: 'newsletter', medium: 'email', campaign: 'reminder', date: '2026-10-10T10:00:00Z' },
    }

    it('spenta (default): nessun attributo di provenienza, solo la data di creazione', async () => {
      newContact()
      await call({ contact: { email: TEST_EMAIL, attributes: { NOME: 'Prova' } }, source })
      expect(vi.mocked(upsertContact).mock.calls[0][0].attributes).toEqual({
        NOME: 'Prova',
        ORIGINE_CONTATTO_DATA: OGGI,
      })
    })

    it('accesa: nuovo contatto riceve ORIGINE e ULTIMA', async () => {
      vi.stubEnv('CRM_SOURCE_ATTRIBUTES', 'on')
      newContact()
      await call({ contact: { email: TEST_EMAIL }, source })
      const attributes = vi.mocked(upsertContact).mock.calls[0][0].attributes
      expect(attributes).toMatchObject({
        ORIGINE_SORGENTE: 'google',
        ORIGINE_CAMPAGNA: 'openday',
        ULTIMA_SORGENTE: 'newsletter',
        ULTIMA_CAMPAGNA: 'reminder',
      })
    })

    it('accesa: contatto con ORIGINE già salvata aggiorna solo ULTIMA', async () => {
      vi.stubEnv('CRM_SOURCE_ATTRIBUTES', 'on')
      vi.mocked(getContact).mockResolvedValue({
        attributes: { ORIGINE_SORGENTE: 'facebook' },
      } as never)
      await call({ contact: { email: TEST_EMAIL }, source })
      const attributes = vi.mocked(upsertContact).mock.calls[0][0].attributes!
      expect(Object.keys(attributes).filter((k) => k.startsWith('ORIGINE_'))).toEqual([])
      expect(attributes.ULTIMA_SORGENTE).toBe('newsletter')
    })

    it('il browser non può scrivere ORIGINE direttamente negli attributi', async () => {
      vi.stubEnv('CRM_SOURCE_ATTRIBUTES', 'on')
      vi.mocked(getContact).mockResolvedValue({
        attributes: { ORIGINE_SORGENTE: 'facebook' },
      } as never)
      await call({ contact: { email: TEST_EMAIL, attributes: { ORIGINE_SORGENTE: 'falsa' } } })
      const attributes = vi.mocked(upsertContact).mock.calls[0][0].attributes!
      expect(attributes).not.toHaveProperty('ORIGINE_SORGENTE')
    })

    it('accesa: la provenienza va anche nell’evento Brevo che avvia le automazioni', async () => {
      vi.stubEnv('CRM_SOURCE_ATTRIBUTES', 'on')
      newContact()
      await call({ contact: { email: TEST_EMAIL }, event: { event_name: 'submit_openday_form' }, source })
      const properties = vi.mocked(trackEvent).mock.calls[0][0].properties
      expect(properties).toMatchObject({ ultima_campagna: 'reminder' })
      // Evento leggero: la prima provenienza resta solo sul contatto
      expect(properties).not.toHaveProperty('origine_sorgente')
    })

    it('spenta: l’evento parte senza provenienza', async () => {
      newContact()
      await call({ contact: { email: TEST_EMAIL }, event: { event_name: 'submit_openday_form' }, source })
      expect(vi.mocked(trackEvent).mock.calls[0][0].properties).toEqual({})
    })
  })

  it('modulo newsletter: la lista 43 "Studenti - newsletter" è ammessa, la 42 no', async () => {
    newContact()
    await call({ contact: { email: TEST_EMAIL, listIds: [43, 42, 18] } })
    expect(vi.mocked(upsertContact).mock.calls[0][0].listIds).toEqual([43])
  })
})

describe('Meta dal server', () => {
  const invio = (consent: unknown) => ({
    contact: { email: TEST_EMAIL, attributes: {}, listIds: [] },
    event: { event_name: 'submit_brochure_form', event_properties: {} },
    event_id: 'abcd-1234-efgh',
    consent,
  })
  it('parte solo con il consenso dato in questo invio', async () => {
    vi.mocked(sendCapiEvent).mockClear()
    vi.mocked(getContact).mockResolvedValue({ attributes: { CONSENSO_PROFILAZIONE: true } } as never)
    await call(invio({ profilazione: false }))
    expect(sendCapiEvent).not.toHaveBeenCalled()
    await call(invio({ profilazione: true }))
    expect(sendCapiEvent).toHaveBeenCalledOnce()
    expect(vi.mocked(sendCapiEvent).mock.calls[0][0].contatti).toBe(false)
  })
  it('con la sola casella Meta manda i contatti, senza i codici del pixel, e salva il consenso', async () => {
    vi.mocked(sendCapiEvent).mockClear()
    vi.mocked(upsertContact).mockClear()
    vi.mocked(getContact).mockResolvedValue({ attributes: {} } as never)
    await call(invio({ profilazione: false, meta: true }))
    const input = vi.mocked(sendCapiEvent).mock.calls[0][0]
    expect(input.contatti).toBe(true)
    expect(input.fbp).toBeUndefined()
    expect(input.clickId).toBeUndefined()
    const salvato = JSON.stringify(vi.mocked(upsertContact).mock.calls[0])
    expect(salvato).toContain('"CONSENSO_META":true')
    expect(salvato).not.toContain('CONSENSO_PROFILAZIONE')
  })
  it('la casella Meta deve essere un sì esplicito', async () => {
    vi.mocked(sendCapiEvent).mockClear()
    await call(invio({ profilazione: false, meta: 'true' }))
    expect(sendCapiEvent).not.toHaveBeenCalled()
  })
})
