import type { NextApiRequest, NextApiResponse } from 'next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@neondatabase/serverless', () => ({ neon: () => sqlMock }))

import googleHandler from '@pages/api/admin/adv/google'
import metaHandler from '@pages/api/admin/adv/meta'
import { advChannel, byChannel, cleanRows } from '@modules/admin/adv'
import { toSpendRows } from '@modules/admin/meta'
import { loadAdv, type FunnelData } from '@modules/admin/dashboard'
import { freePeriod } from '@modules/admin/periods'

function call(handler: typeof googleHandler, req: Partial<NextApiRequest>) {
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
  return handler({ headers: {}, cookies: {}, ...req } as NextApiRequest, res as unknown as NextApiResponse).then(() => res)
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgres://test')
  sqlMock.mockReset().mockResolvedValue([])
})

describe('spesa ADV', () => {
  it('push e pull: solo le campagne di ricerca Google sono pull', () => {
    expect(advChannel('google', 'SEARCH')).toBe('pull')
    expect(advChannel('google', 'PERFORMANCE_MAX')).toBe('push')
    expect(advChannel('meta', 'OUTCOME_LEADS')).toBe('push')
  })

  it('righe pulite: date, importi e campagna obbligatori', () => {
    const rows = cleanRows(
      [
        { giorno: '2026-12-01', campagna_id: 12, campagna: 'Interni', tipo: 'SEARCH', spesa: 10.456, clic: 4 },
        { giorno: 'ieri', campagna_id: 1, spesa: 1 },
        { giorno: '2026-12-01', campagna_id: 2, spesa: -3 },
        'x',
      ],
      'google'
    )
    expect(rows).toEqual([
      { giorno: '2026-12-01', piattaforma: 'google', campagna_id: '12', campagna: 'Interni', tipo: 'SEARCH', spesa: 10.46, impression: 0, clic: 4, conversioni: 0 },
    ])
  })

  it('Meta: lead e registrazioni come conversioni', () => {
    const rows = toSpendRows([
      {
        date_start: '2026-12-02',
        campaign_id: '9',
        campaign_name: 'Open day',
        objective: 'OUTCOME_LEADS',
        spend: '25.50',
        impressions: '3000',
        clicks: '80',
        actions: [
          { action_type: 'lead', value: '3' },
          { action_type: 'link_click', value: '80' },
          { action_type: 'offsite_conversion.fb_pixel_complete_registration', value: '1' },
        ],
      },
    ])
    expect(rows[0]).toMatchObject({ piattaforma: 'meta', spesa: 25.5, clic: 80, conversioni: 4 })
  })

  it('totali per canale', () => {
    const t = byChannel([
      { piattaforma: 'meta', canale: 'push', campagna_id: '1', campagna: '', tipo: '', spesa: 100, impression: 0, clic: 10, conversioni: 0 },
      { piattaforma: 'google', canale: 'pull', campagna_id: '2', campagna: '', tipo: 'SEARCH', spesa: 50.5, impression: 0, clic: 20, conversioni: 0 },
    ])
    expect(t.totale.spesa).toBe(150.5)
    expect(t.push.clic).toBe(10)
  })
})

describe('invio della spesa Google', () => {
  it('senza la chiave giusta non scrive nulla', async () => {
    vi.stubEnv('ADV_INGEST_SECRET', 'segreto')
    const res = await call(googleHandler, { method: 'POST', headers: { 'x-miia-key': 'sbagliato' }, body: { rows: [] } })
    expect(res.statusCode).toBe(401)
    vi.stubEnv('ADV_INGEST_SECRET', '')
    expect((await call(googleHandler, { method: 'POST', headers: { 'x-miia-key': '' }, body: {} })).statusCode).toBe(401)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('con la chiave salva le righe valide', async () => {
    vi.stubEnv('ADV_INGEST_SECRET', 'segreto')
    const res = await call(googleHandler, {
      method: 'POST',
      headers: { 'x-miia-key': 'segreto' },
      body: { rows: [{ giorno: '2026-12-01', campagna_id: '1', spesa: 3 }] },
    })
    expect(res).toMatchObject({ statusCode: 200, body: { ok: true, saved: 1 } })
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
})

describe('aggiornamento Meta', () => {
  it('solo dal cron con CRON_SECRET o da un admin', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await call(metaHandler, { method: 'GET', headers: { authorization: 'Bearer undefined' } })).statusCode).toBe(401)
    vi.stubEnv('CRON_SECRET', 'cron')
    vi.stubEnv('META_ACCESS_TOKEN', '')
    const res = await call(metaHandler, { method: 'GET', headers: { authorization: 'Bearer cron' } })
    expect(res.statusCode).toBe(503)
  })
})

describe('costo per risultato', () => {
  const funnel = {
    period: freePeriod('2026-12-01', '2026-12-10'),
    newsletter: 0,
    nuoviPerCanale: { push: 20, pull: 10, organico: 5, social: 0, email: 0, diretto: 3, altro: 0 },
    iscrittiPerCanale: { push: 1, pull: 0, organico: 0, social: 0, email: 0, diretto: 0, altro: 0 },
    steps: [
      { id: 'visite', value: 1000 },
      { id: 'contatti', value: 38 },
      { id: 'iscritti', value: 2 },
    ],
  } as FunnelData

  it('spesa / risultati, con "pochi dati" sotto 5', async () => {
    sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
      if (strings.join('').includes('max(aggiornata_il)')) return [{ piattaforma: 'meta', ultimo: '2026-12-10' }]
      return [
        { piattaforma: 'meta', campagna_id: '1', campagna: 'A', tipo: '', spesa: 300, impression: 0, clic: 0, conversioni: 0 },
        { piattaforma: 'google', campagna_id: '2', campagna: 'B', tipo: 'SEARCH', spesa: 100, impression: 0, clic: 0, conversioni: 0 },
      ]
    })
    const adv = await loadAdv(funnel.period, undefined, funnel)
    expect(adv.current?.totale.spesa).toBe(400)
    expect(adv.costi).toEqual([
      { id: 'contatti', costo: 10.53, pochiDati: false },
      { id: 'iscritti', costo: 200, pochiDati: true },
    ])
    expect(adv.perCanale?.push).toMatchObject({ spesa: 300, contatti: 20, costoContatto: 15, iscritti: 1, costoIscritto: 300 })
    expect(adv.perCanale?.pull).toMatchObject({ spesa: 100, contatti: 10, costoContatto: 10, costoIscritto: null })
  })

  it('tabella non ancora creata: "da collegare"', async () => {
    sqlMock.mockRejectedValue(new Error('relation "promozione.spesa" does not exist'))
    expect((await loadAdv(funnel.period, undefined, funnel)).error).toBe('da collegare')
  })
})
