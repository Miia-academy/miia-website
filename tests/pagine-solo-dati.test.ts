import { describe, expect, it } from 'vitest'
import { canShowStory, isPageComponent, PAGE_COMPONENTS, personRedirect } from '@modules/page-types'
import { buildSitemap } from '@modules/sitemap'

// Content types in Storyblok (space 311109) that are data used inside the pages
const DATA_COMPONENTS = ['person', 'course', 'event', 'location', 'form', 'banner', 'banner_sito', 'nav', 'term_condition', 'business', 'job']

describe('stories that are pages', () => {
  it.each(PAGE_COMPONENTS)('%s has its own address', (component) => {
    expect(isPageComponent(component)).toBe(true)
    expect(canShowStory(component, false)).toBe(true)
  })

  it.each(DATA_COMPONENTS)('%s is a 404 on the published site', (component) => {
    expect(isPageComponent(component)).toBe(false)
    expect(canShowStory(component, false)).toBe(false)
  })

  it.each(DATA_COMPONENTS)('%s still opens in draft, for the Visual Editor', (component) => {
    expect(canShowStory(component, true)).toBe(true)
  })

  it('a story without content type is not a page', () => {
    expect(canShowStory(undefined, false)).toBe(false)
    expect(canShowStory(null, false)).toBe(false)
  })
})

describe('sitemap without data stories', () => {
  it('leaves out students, teachers, courses, events and locations', () => {
    const xml = buildSitemap([
      { full_slug: 'corsi/interior-design/studenti/margherita-pizzato', content: { component: 'person' } },
      { full_slug: 'docenti/serena-turri', content: { component: 'person' } },
      { full_slug: 'corsi/interior-design-arredo/corsi-interni-primo-livello/76-corso-interni-padova-serale', content: { component: 'course' } },
      { full_slug: 'open-day/interior-design/eventi-openday-interni/open-day-interni-gennaio', content: { component: 'event' } },
      { full_slug: 'sedi/sede-treviso', content: { component: 'location' } },
      { full_slug: 'docenti/', content: { component: 'page' } },
    ])
    expect(xml).toContain('<loc>https://miia.it/docenti</loc>')
    expect(xml.match(/<url>/g)).toHaveLength(1)
  })
})

describe('students and teachers already known to Google', () => {
  it.each([
    ['corsi/interior-design/studenti/margherita-pizzato', '/studenti/'],
    ['studenti/mario-rossi', '/studenti/'],
    ['docenti/serena-turri', '/docenti/'],
  ])('%s → %s', (slug, destination) => {
    expect(personRedirect(slug)).toBe(destination)
  })

  it('other people stay a 404', () => {
    expect(personRedirect('persone/altro')).toBeNull()
  })
})
