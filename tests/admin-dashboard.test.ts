import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@neondatabase/serverless', () => ({ neon: () => sqlMock }))
vi.mock('@modules/brevo', () => ({ brevoFetch: vi.fn() }))
vi.mock('@modules/openday-accesso', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@modules/openday-accesso')>()),
  loadOpenday: vi.fn(),
}))
vi.mock('@modules/admin/ga4', () => ({ ga4ActiveUsers: vi.fn(), ga4Site: vi.fn() }))

import { brevoFetch } from '@modules/brevo'
import { loadOpenday } from '@modules/openday-accesso'
import { ga4ActiveUsers, ga4Site } from '@modules/admin/ga4'
import { loadDashboard } from '@modules/admin/dashboard'
import { resetContactsCache } from '@modules/admin/contacts'
import {
  buildCycles,
  currentPhase,
  freePeriod,
  pickPeriod,
  previousPeriod,
} from '@modules/admin/periods'
import { channel, countContacts, insights, type Contatto } from '@modules/admin/contacts'

const NOW = new Date('2026-12-11T15:00:00Z')

function evento(codice: string, inizio: string, titolo = codice) {
  return { codice, titolo, area: 'interni', livello: '', inizio: new Date(inizio), link: '', modulo: '' }
}

function contatto(id: number, creato: string, attr: Record<string, unknown>, liste = [25]): any {
  return { id, createdAt: `${creato}T10:00:00+01:00`, listIds: liste, attributes: attr }
}

const CONTACTS = [
  contatto(1, '2026-11-20', { BROCHURE_DATA: '2026-11-20', INTERESSE_AREA: 'interior', INTERESSE_SCOPO: ['lavoro'], NEWSLETTER: true, ORIGINE_SORGENTE: 'facebook', ORIGINE_MEZZO: 'paid' }, [15, 25]),
  contatto(2, '2026-12-02', { OPENDAY_DATA: '2026-12-14', INTERESSE_AREA: 'interior', INTERESSE_INIZIO: ['prossima'], ORIGINE_SORGENTE: 'google', ORIGINE_MEZZO: 'cpc' }, [16]),
  contatto(3, '2026-11-01', { OPENDAY_DATA: '2026-11-16', OPENDAY_PRESENTE: true, INTERESSE_AREA: 'fashion', FINALITA: ['aggiornamento'] }, [16]),
  contatto(4, '2026-12-05', { NEWSLETTER: true }, [42]), // diplomato: non è un possibile studente
]

beforeEach(() => {
  resetContactsCache()
  vi.stubEnv('DATABASE_URL', 'postgres://test')
  vi.stubEnv('GA4_PROPERTY_ID', '')
  sqlMock.mockReset().mockResolvedValue([{ iniziate: 6, iscritti: 2 }])
  vi.mocked(brevoFetch).mockReset().mockResolvedValue({ contacts: CONTACTS, count: CONTACTS.length })
  vi.mocked(loadOpenday).mockReset().mockResolvedValue([
    evento('open-day-interni-novembre', '2026-11-16T20:00:00Z'),
    evento('open-day-interni-dicembre', '2026-12-14T20:00:00Z', 'Interior design'),
    evento('open-day-moda-dicembre', '2026-12-14T18:00:00Z', 'Moda'),
  ])
  vi.mocked(ga4ActiveUsers).mockReset().mockResolvedValue(null)
  vi.mocked(ga4Site).mockReset().mockResolvedValue(null)
})

describe('cicli di promozione', () => {
  const cycles = buildCycles([{ day: '2026-11-16', titoli: [] }, { day: '2026-12-14', titoli: [] }])

  it('tre fasi: informazione, 2 settimane di conversione open day, 14 giorni di conversione iscrizione', () => {
    expect(cycles[0]).toMatchObject({ from: '2026-09-21', to: '2026-11-30' })
    expect(cycles[0].phases).toEqual([
      { id: 'informazione', from: '2026-09-21', to: '2026-11-02' },
      { id: 'conversione_openday', from: '2026-11-03', to: '2026-11-16' },
      { id: 'conversione_iscrizione', from: '2026-11-17', to: '2026-11-30' },
    ])
  })

  it('il ciclo dopo parte il giorno dopo la fine del precedente', () => {
    expect(cycles[1]).toMatchObject({ from: '2026-12-01', to: '2026-12-28' })
    expect(cycles[1].phases?.[0]).toEqual({ id: 'conversione_openday', from: '2026-12-01', to: '2026-12-14' })
  })

  it('senza scelta: il ciclo in corso; fase e giorni rimasti', () => {
    const p = pickPeriod({}, cycles, '2026-12-11')
    expect(p.id).toBe('2026-12-14')
    expect(currentPhase(p, '2026-12-11')).toMatchObject({ phase: { id: 'conversione_openday' }, giorniAllaFine: 3 })
    expect(previousPeriod(p, cycles)?.id).toBe('2026-11-16')
  })

  it('periodo libero e ultimi N giorni, confrontati con lo stesso numero di giorni prima', () => {
    const p = pickPeriod({ da: '2026-11-10', a: '2026-11-01' }, cycles, '2026-12-11')
    expect(p).toMatchObject({ kind: 'libero', from: '2026-11-01', to: '2026-11-10' })
    expect(previousPeriod(p, cycles)).toMatchObject({ from: '2026-10-22', to: '2026-10-31' })
    expect(pickPeriod({ giorni: '30' }, cycles, '2026-12-11')).toMatchObject({ from: '2026-11-12', to: '2026-12-11' })
  })
})

describe('contatti', () => {
  const list: Contatto[] = CONTACTS.map((c) => ({ id: c.id, creato: c.createdAt.slice(0, 10), liste: c.listIds, attr: c.attributes }))

  it('conta per periodo, solo i possibili studenti', () => {
    const c = countContacts(list, freePeriod('2026-11-15', '2026-12-10'))
    expect(c).toMatchObject({ nuovi: 2, newsletter: 1, brochure: 1, openday: 1, presenti: 1 })
  })

  it('canale: Meta a pagamento = push, Google a pagamento = pull', () => {
    expect(channel('facebook', 'paid')).toBe('push')
    expect(channel('google', 'cpc')).toBe('pull')
    expect(channel('google.com', 'organic')).toBe('organico')
    expect(channel('(direct)', '(none)')).toBe('diretto')
    expect(channel('instagram', 'social')).toBe('social')
  })

  it('insight: area e scopo uniscono attributi nuovi e vecchi', () => {
    const b = insights(list.slice(0, 3))
    expect(b.find((x) => x.id === 'area')?.righe).toEqual([
      { label: 'Interni', n: 2 },
      { label: 'Moda', n: 1 },
    ])
    expect(b.find((x) => x.id === 'scopo')?.righe.map((r) => r.label)).toEqual(['Cambiare lavoro', 'Aggiornare le competenze'])
  })
})

describe('cruscotto admin', () => {
  it('funnel del ciclo in corso, con il confronto con il ciclo prima', async () => {
    const d = await loadDashboard({}, NOW)
    expect(d.period.id).toBe('2026-12-14')
    expect(d.period.titoli).toEqual(['Interior design', 'Moda'])
    const v = Object.fromEntries(d.current.steps.map((s) => [s.id, s.value]))
    expect(v).toMatchObject({ contatti: 1, openday: 1, presenti: null, iniziate: 6, iscritti: 2 })
    expect(d.current.steps.find((s) => s.id === 'presenti')?.note).toBe('dopo l’open day')
    expect(d.previous?.steps.find((s) => s.id === 'presenti')?.value).toBe(1)
    expect(d.totals).toEqual({ newsletter: 2, brochure: 1 })
  })

  it('visite: "da collegare" finché GA4 non è configurato, poi il numero del periodo', async () => {
    const d = await loadDashboard({}, NOW)
    expect(d.current.steps[0]).toMatchObject({ value: null, note: 'Google Analytics da collegare' })
    vi.mocked(ga4ActiveUsers).mockResolvedValue({ users: 1200, sessions: 1800 })
    const e = await loadDashboard({ ciclo: '2026-12-14' }, NOW)
    expect(e.current.steps[0].value).toBe(1200)
    // il periodo arriva al massimo a oggi
    expect(vi.mocked(ga4ActiveUsers)).toHaveBeenCalledWith('2026-12-01', '2026-12-11')
  })

  it('una fonte che non risponde non blocca le altre', async () => {
    sqlMock.mockRejectedValue(new Error('db giù'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = await loadDashboard({}, NOW)
    expect(d.current.steps.find((s) => s.id === 'iniziate')).toMatchObject({ value: null, note: 'non disponibile' })
    expect(d.current.steps.find((s) => s.id === 'contatti')?.value).toBe(1)
  })
})

describe('sito: visite accanto ai contatti', () => {
  it('raggruppa le sorgenti GA4 negli stessi canali dei contatti', async () => {
    vi.mocked(ga4Site).mockResolvedValue({
      sorgenti: [
        { sorgente: 'google', mezzo: 'organic', sessioni: 30 },
        { sorgente: 'google', mezzo: 'cpc', sessioni: 12 },
        { sorgente: 'bing', mezzo: 'organic', sessioni: 5 },
      ],
      pagine: [{ percorso: '/corsi', visualizzazioni: 40, utenti: 25 }],
    })
    const { site } = await loadDashboard({}, NOW)
    expect(site.canali.find((r) => r.canale === 'organico')?.sessioni).toBe(35)
    expect(site.canali.find((r) => r.canale === 'pull')?.sessioni).toBe(12)
    expect(site.pagine?.[0].percorso).toBe('/corsi')
  })

  it('senza Google Analytics restano i contatti', async () => {
    const { site } = await loadDashboard({}, NOW)
    expect(site.pagine).toBeNull()
    expect(site.canali.every((r) => r.sessioni === null)).toBe(true)
  })
})
