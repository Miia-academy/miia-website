import { describe, expect, it } from 'vitest'
import { createHmac } from 'node:crypto'
import { coverPaths, findCover, pagePath, validKey, validSignature } from '@modules/creatives'

describe('Generatore creatività', () => {
  it('controlla la firma di Storyblok', () => {
    const body = '{"action":"published"}'
    const signature = createHmac('sha1', 'segreto').update(body).digest('hex')
    expect(validSignature(body, signature, 'segreto')).toBe(true)
    expect(validSignature(body, signature, 'altro')).toBe(false)
    expect(validSignature(body, undefined, 'segreto')).toBe(false)
    expect(validSignature(body, signature, '')).toBe(false)
  })

  it("controlla la chiave nell'indirizzo", () => {
    expect(validKey('segreto', 'segreto')).toBe(true)
    expect(validKey('altro', 'segreto')).toBe(false)
    expect(validKey(['segreto'], 'segreto')).toBe(false)
    expect(validKey('', '')).toBe(false)
  })

  it('trova la Copertina nel corpo della pagina', () => {
    expect(findCover({ body: [{ component: 'section' }, { component: 'cover', _uid: 'c' }] })?._uid).toBe('c')
    expect(findCover({ body: [{ component: 'section' }] })).toBeUndefined()
    expect(findCover(undefined)).toBeUndefined()
  })

  it('aggiorna pagina, versioni e viste per le creatività', () => {
    const cover = { versions: [{ id: 'Mobili' }, { id: 'cucina' }, { id: '' }] }
    expect(coverPaths('corsi/interior-design', cover)).toEqual([
      '/corsi/interior-design',
      '/versione/mobili/corsi/interior-design',
      '/versione/cucina/corsi/interior-design',
      '/creativita/predefinita/corsi/interior-design',
      '/creativita/mobili/corsi/interior-design',
      '/creativita/cucina/corsi/interior-design',
    ])
    expect(coverPaths('home', { versions: [{ id: 'a' }] })).toEqual([
      '/',
      '/versione/a',
      '/creativita/predefinita',
      '/creativita/a',
    ])
    expect(pagePath('/lavoro/')).toBe('/lavoro')
  })
})

describe('Impronta della Copertina', () => {
  it('cambia solo se cambia la Copertina', async () => {
    const { coverFingerprint } = await import('@modules/creatives')
    const a = { component: 'cover', versions: [{ id: 'a' }] }
    expect(coverFingerprint(a)).toBe(coverFingerprint({ component: 'cover', versions: [{ id: 'a' }] }))
    expect(coverFingerprint(a)).not.toBe(coverFingerprint({ component: 'cover', versions: [{ id: 'b' }] }))
  })
})
