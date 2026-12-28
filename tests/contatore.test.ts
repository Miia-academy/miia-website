import { describe, expect, it } from 'vitest'
import { percorsoContatore, sceltaBanner } from '@modules/contatore'
import { pulisciEventoAnalytics } from '@modules/web-analytics'

describe('contatore anonimo', () => {
  it('usa solo passo, fonte e annuncio, mai il codice di clic', () => {
    const path = percorsoContatore('visita', {
      source: 'meta', medium: 'paid_social', content: 'Dettagli 1A', click_id: 'fbclid:SEGRETO',
    })
    expect(path).toBe('/conta/visita/meta/dettagli-1a')
  })
  it('riconosce le fonti', () => {
    const f = (source?: string, medium?: string) => percorsoContatore('visita', { source, medium }).split('/')[3]
    expect(f('l.instagram.com')).toBe('meta')
    expect(f('ig')).toBe('meta')
    expect(f('google', 'cpc')).toBe('google-annunci')
    expect(f('google.com', 'organic')).toBe('google')
    expect(f('(direct)')).toBe('diretto')
    expect(percorsoContatore('visita')).toBe('/conta/visita/diretto/nessuno')
  })
  it('distingue le scelte del banner', () => {
    expect(sceltaBanner({})).toBeNull()
    expect(sceltaBanner({ '1': true, '2': true, '3': true, '4': true, '5': true })).toBe('accetta')
    expect(sceltaBanner({ '1': true, '2': false, '3': false, '4': false, '5': false })).toBe('rifiuta')
    expect(sceltaBanner({ '1': true, '4': true, '5': false })).toBe('parziale')
  })
  it('passa dal filtro di Vercel Analytics', () => {
    const url = 'https://miia.it/conta/visita/meta/x'
    expect(pulisciEventoAnalytics({ type: 'pageview', url })?.url).toBe(url)
  })
})
