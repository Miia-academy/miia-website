import { describe, expect, it } from 'vitest'
// @ts-expect-error: copia interna di Next, senza tipi
import { compile, match } from 'next/dist/compiled/path-to-regexp'
import { redirectCorsi } from '@config/corsi'
import { redirectVecchi } from '@config/redirect-vecchi'

/** Dove porta un indirizzo, con le regole nell'ordine di next.config.ts. */
function redirectOf(path: string): string | null {
  for (const r of [...redirectCorsi(), ...redirectVecchi()]) {
    const m = match(r.source, { decode: decodeURIComponent })(path)
    if (m) return compile(r.destination)(m.params)
  }
  return null
}

describe('redirect dagli indirizzi vecchi', () => {
  it('le pagine corso arrivano in un solo passaggio, senza "/" finale', () => {
    expect(redirectOf('/corsi/interior-design/corso-interior-design-primo-livello')).toBe('/corsi/interior-design-arredo')
    expect(redirectOf('/corsi/interior-design/corso-interior-design-secondo-livello')).toBe('/corsi/interior-design-cantiere')
    expect(redirectOf('/corsi/fashion-design/corso-fashion-design-primo-livello')).toBe('/corsi/fashion-design-modellista')
    expect(redirectOf('/corsi/interior-design/corso-interior-design-primo-livello/corsi-interni-primo-livello/75-x')).toBe(
      '/corsi/interior-design-arredo/corsi-interni-primo-livello/75-x',
    )
  })

  it('sito precedente: interni e moda', () => {
    expect(redirectOf('/corsi/interni/corso-interni-primo-livello')).toBe('/corsi/interior-design-arredo')
    expect(redirectOf('/corsi/interni/corso-interni-secondo-livello')).toBe('/corsi/interior-design-cantiere')
    expect(redirectOf('/corsi/interni')).toBe('/corsi/interior-design')
    expect(redirectOf('/corsi/interni/altro')).toBe('/corsi/interior-design')
    expect(redirectOf('/corsi/moda')).toBe('/corsi/fashion-design')
    expect(redirectOf('/corsi/moda/corso-moda-primo-livello')).toBe('/corsi/fashion-design-modellista')
  })

  it('brochure interior senza scopo: apre la versione lavoro, le altre restano', () => {
    const base = '/documenti/presentazione-corso'
    expect(redirectOf(`${base}-interior-design-primo-livello.pdf`)).toBe(`${base}-interior-design-primo-livello-lavoro.pdf`)
    expect(redirectOf(`${base}-interior-design-secondo-livello.pdf`)).toBe(`${base}-interior-design-secondo-livello-lavoro.pdf`)
    expect(redirectOf(`${base}-interior-design-primo-livello-studio.pdf`)).toBeNull()
    expect(redirectOf(`${base}-fashion-design-primo-livello.pdf`)).toBeNull()
  })

  it('progetti rinominati e offerte di lavoro', () => {
    expect(redirectOf('/progetti/interior-design/progetto-db-2025')).toBe('/progetti/interior-design/progetto-interni-db-marzo-2025')
    expect(redirectOf('/progetti/interior-design/progetto-jf-2024')).toBe('/progetti/interior-design/progetto-interni-jf-giugno-2024')
    expect(redirectOf('/offerte-lavoro/disegnatore-tecnico')).toBe('/lavoro')
  })

  it('storie spostate in /storie', () => {
    expect(redirectOf('/corsi/interior-design/storie')).toBe('/storie')
    expect(redirectOf('/corsi/interior-design/storie/interior-design-per-passione')).toBe('/storie/interior-design/interior-design-per-passione')
    expect(redirectOf('/storie/interior-design')).toBe('/storie')
    expect(redirectOf('/storie/fashion-design')).toBe('/storie')
  })

  it('le pagine attuali non vengono toccate', () => {
    for (const p of ['/storie', '/storie/interior-design/interior-design-per-passione', '/corsi/interior-design', '/corsi/fashion-design', '/corsi/interior-design-arredo', '/progetti/interior-design/progetto-interni-db-marzo-2025', '/lavoro']) {
      expect(redirectOf(p)).toBeNull()
    }
  })
})
