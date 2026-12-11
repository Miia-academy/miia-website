import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@neondatabase/serverless', () => ({ neon: () => sqlMock }))
vi.mock('@modules/brevo', () => ({ brevoFetch: vi.fn() }))
vi.mock('@modules/openday-accesso', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@modules/openday-accesso')>()),
  loadOpenday: vi.fn(),
}))
vi.mock('@modules/admin/ga4', () => ({ ga4ActiveUsers: vi.fn() }))

import { brevoFetch } from '@modules/brevo'
import { loadOpenday } from '@modules/openday-accesso'
import { ga4ActiveUsers } from '@modules/admin/ga4'
import { loadDashboard } from '@modules/admin/dashboard'

const NOW = new Date('2026-12-11T15:00:00Z')

function evento(codice: string, inizio: string, titolo = codice) {
  return { codice, titolo, area: 'interni', livello: '', inizio: new Date(inizio), link: '', modulo: '' }
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgres://test')
  sqlMock.mockReset().mockResolvedValue([
    { iniziate: 40, iniziate_periodo: 12, in_bozza: 25, iscritti: 15, iscritti_periodo: 4 },
  ])
  vi.mocked(brevoFetch).mockReset().mockImplementation(async (_url: string, opts?: any) => {
    const p = opts?.params || {}
    if (p.filter?.startsWith('equals(OPENDAY_DATA')) return { count: 7 }
    if (p.filter === 'equals(NEWSLETTER,true)') return { count: p.createdSince ? 9 : 254 }
    if (p.listIds === 15) return { count: p.createdSince ? 20 : 315 }
    return { count: 0 }
  })
  vi.mocked(loadOpenday).mockReset().mockResolvedValue([
    evento('open-day-interni-novembre', '2026-11-16T20:00:00Z'),
    evento('open-day-interni-dicembre', '2026-12-14T20:00:00Z', 'Interior design'),
    evento('open-day-moda-gennaio', '2027-01-20T20:00:00Z'),
  ])
  vi.mocked(ga4ActiveUsers).mockReset().mockResolvedValue(null)
})

describe('cruscotto admin', () => {
  it('somma i numeri delle tre fonti', async () => {
    const d = await loadDashboard(NOW)
    expect(d.newsletter).toMatchObject({ value: 254, hint: expect.stringContaining('+9') })
    expect(d.brochure).toMatchObject({ value: 315, hint: expect.stringContaining('+20') })
    expect(d.iniziate).toMatchObject({ value: 40, hint: expect.stringContaining('25 ancora in corso') })
    expect(d.iscritti).toMatchObject({ value: 15, hint: expect.stringContaining('+4') })
  })

  it('prossimo open day: il primo non finito, contato per data su Brevo', async () => {
    const d = await loadDashboard(NOW)
    expect(d.openday.value).toBe(7)
    expect(d.openday.prossimo?.giorno).toBe('2026-12-14')
    expect(vi.mocked(brevoFetch)).toHaveBeenCalledWith(
      '/contacts',
      expect.objectContaining({ params: expect.objectContaining({ filter: 'equals(OPENDAY_DATA,"2026-12-14")' }) })
    )
  })

  it('visite: "da collegare" finché GA4 non è configurato, poi il numero', async () => {
    expect((await loadDashboard(NOW)).visite).toMatchObject({ value: null, error: 'Google Analytics da collegare' })
    vi.mocked(ga4ActiveUsers).mockResolvedValueOnce({ users: 1200, sessions: 1800 })
    expect((await loadDashboard(NOW)).visite.value).toBe(1200)
  })

  it('una fonte che non risponde non blocca le altre', async () => {
    sqlMock.mockRejectedValue(new Error('db giù'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = await loadDashboard(NOW)
    expect(d.iniziate).toMatchObject({ value: null, error: 'non disponibile' })
    expect(d.iscritti.value).toBeNull()
    expect(d.newsletter.value).toBe(254)
  })
})
