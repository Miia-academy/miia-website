import { describe, expect, it } from 'vitest'
import { course, courseName, coursePage, oneLine, organization } from '@modules/structured-data'
import type { ProcessedCourse, ProcessedLocation } from '@modules/cache'

const treviso = {
  uuid: 'tv',
  title: 'Treviso',
  address: 'Via Zorzetto 20 \nPalazzo Brusch\n - 31100 Treviso\n',
  gps: '45.66/12.24',
  component: 'location',
  _uid: 'l1',
} as ProcessedLocation

const edizione = (over: Partial<ProcessedCourse>) =>
  ({
    uuid: 'c',
    _uid: 'c',
    component: 'course',
    title: 'Corso Interior Design - Treviso',
    location: 'tv',
    days: ['Martedi', 'Giovedì'],
    hours: ['20:00/23:00'],
    starts: '2027-03-16 00:00',
    ends: '2028-03-18 00:00',
    page: { linktype: 'story', cached_url: 'corsi/interior-design-arredo/treviso' },
    fullSlug: 'corsi/interior-design-arredo/corsi-interni-primo-livello/75-corso-interni-treviso-serale',
    ...over,
  }) as ProcessedCourse

const meta = { title: 'Arredare con stile, corso di interior design', description: 'Parti da zero', url: 'https://miia.it/corsi/interior-design-arredo' }

describe('schede schema.org', () => {
  it('indirizzo della sede in una riga', () => {
    expect(oneLine(treviso.address)).toBe('Via Zorzetto 20, Palazzo Brusch, 31100 Treviso')
  })

  it('la scuola con le sedi', () => {
    const org = organization([treviso])
    expect(org['@type']).toBe('EducationalOrganization')
    expect(org.location).toEqual([
      expect.objectContaining({ name: 'Made in Italy Academy Treviso', geo: { '@type': 'GeoCoordinates', latitude: 45.66, longitude: 12.24 } }),
    ])
  })

  it.each([
    ['/corsi/interior-design-arredo', { indirizzo: 'interior-design-arredo', sede: undefined }],
    ['/corsi/interior-design-arredo/treviso/', { indirizzo: 'interior-design-arredo', sede: 'treviso' }],
    ['/corsi/interior-design', null],
    ['/corsi/interior-design-arredo/milano', null],
    ['/open-day/interior-design', null],
  ])('pagina corso %s', (path, expected) => {
    expect(coursePage(path)).toEqual(expected)
  })

  it('il corso con le edizioni future, in ordine di inizio', () => {
    const corsi = [
      edizione({ uuid: 'b', starts: '2027-10-05 00:00' }),
      edizione({ uuid: 'a' }),
      edizione({ uuid: 'vecchia', starts: '2026-03-10 00:00' }),
      edizione({ uuid: 'altro', fullSlug: 'corsi/interior-design-cantiere/x/y' }),
    ]
    const ld = course({ indirizzo: 'interior-design-arredo' }, meta, corsi, [treviso], '2026-12-14')!
    const edizioni = ld.hasCourseInstance as Array<Record<string, any>>
    expect(edizioni.map((e) => e.startDate)).toEqual(['2027-03-16', '2027-10-05'])
    expect(edizioni[0]).toMatchObject({
      courseMode: 'Onsite',
      endDate: '2028-03-18',
      location: { name: 'Made in Italy Academy Treviso' },
      courseSchedule: { byDay: ['https://schema.org/Tuesday', 'https://schema.org/Thursday'], startTime: '20:00', endTime: '23:00' },
    })
  })

  it('nella pagina di una sede solo le edizioni della sede', () => {
    const corsi = [edizione({ uuid: 'tv' }), edizione({ uuid: 'pd', page: { linktype: 'story', cached_url: 'corsi/interior-design-arredo/padova' } as any })]
    const ld = course({ indirizzo: 'interior-design-arredo', sede: 'padova' }, meta, corsi, [treviso], '2026-12-14')!
    expect((ld.hasCourseInstance as unknown[]).length).toBe(1)
  })
})

it.each([
  ['Corso di interior design a Treviso | MIIA', 'Corso di interior design a Treviso'],
  ['Arredare con stile, corso di interior design', 'Arredare con stile, corso di interior design'],
])('nome del corso da %s', (title, name) => {
  expect(courseName(title)).toBe(name)
})
