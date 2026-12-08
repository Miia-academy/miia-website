import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CODE_ROUTES,
  coverCode,
  coverCodes,
  isStoryblokPath,
  pickCover,
  versionPath,
  visiblePath,
} from '@modules/cover'
import { canonicalUrl } from '@components/meta'
import { SITE_URL } from '@config/site'

const section = (id: string, title = id) => ({ _uid: `s-${title}`, id, title })

const cover = {
  contents: [section('', 'predefinita')],
  versions: [section('mobili'), section('Esame finale', 'esame'), section('')],
}

describe('codice della versione', () => {
  it('confronta utm_content e Ancora senza maiuscole, accenti e spazi', () => {
    expect(coverCode('Esame finale')).toBe('esame-finale')
    expect(coverCode('  Città_Ottobre ')).toBe('citta-ottobre')
    expect(coverCode(undefined)).toBe('')
  })

  it('tiene i codici corti, per non creare pagine infinite', () => {
    expect(coverCode('x'.repeat(200))).toHaveLength(40)
  })

  it('elenca i codici delle Versioni senza vuoti', () => {
    expect(coverCodes(cover)).toEqual(['mobili', 'esame-finale'])
  })
})

describe('scelta della copertina', () => {
  it('mostra la Versione con quel codice', () => {
    const { code, sections } = pickCover(cover, 'MOBILI')
    expect(code).toBe('mobili')
    expect(sections.map((s) => s.title)).toEqual(['mobili'])
  })

  it('mostra i Contenuti senza codice o con un codice sconosciuto', () => {
    expect(pickCover(cover).sections.map((s) => s.title)).toEqual(['predefinita'])
    expect(pickCover(cover, 'annuncio-vecchio').code).toBe('predefinita')
  })
})

describe('indirizzi', () => {
  it('riscrive la pagina verso la sua versione', () => {
    expect(versionPath('/corsi/interior-design', 'mobili')).toBe('/versione/mobili/corsi/interior-design')
    expect(versionPath('/', 'mobili')).toBe('/versione/mobili')
  })

  it('toglie il prefisso interno da canonico, banner e tracciamenti', () => {
    expect(visiblePath('/versione/mobili/corsi/interior-design?utm_content=mobili')).toBe('/corsi/interior-design')
    expect(visiblePath('/versione/mobili')).toBe('/')
    expect(visiblePath('/creativita/predefinita/corsi/x')).toBe('/corsi/x')
    expect(visiblePath('/versioni-di-prova')).toBe('/versioni-di-prova')
    expect(canonicalUrl('/versione/mobili/corsi/interior-design')).toBe(`${SITE_URL}/corsi/interior-design`)
  })

  it('non riscrive mai le pagine scritte nel codice', () => {
    expect(isStoryblokPath('/corsi/interior-design')).toBe(true)
    expect(isStoryblokPath('/studenti')).toBe(true)
    expect(isStoryblokPath('/studenti/login')).toBe(false)
    expect(isStoryblokPath('/open-day/accedi/abc')).toBe(false)
  })

  it('conosce tutte le pagine della cartella pages', () => {
    const pagesDir = join(__dirname, '..', 'pages')
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) walk(path)
        else if (name.endsWith('.tsx')) files.push(relative(pagesDir, path))
      }
    }
    walk(pagesDir)

    const routes = files
      .filter((file) => !file.startsWith('api') && !/^(_app|_document|404|index|\[\.\.\.slug\])\.tsx$/.test(file))
      // First fixed part of the address: pages/open-day/accedi/[codice].tsx → /open-day/accedi
      .map((file) => '/' + file.replace(/\.tsx$/, '').split('/').filter((part) => !part.startsWith('[') && part !== 'index').join('/'))

    for (const route of routes) {
      expect(isStoryblokPath(route), `${route} va aggiunta a CODE_ROUTES`).toBe(false)
    }
    expect(CODE_ROUTES.length).toBeGreaterThan(0)
  })
})
