import { describe, expect, it } from 'vitest'
import { createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { storyblokInit } from '@storyblok/react'
import Cover from '@components/cover'
import { CoverContext, type CoverChoice } from '@modules/cover-context'
import Section from '@components/section'
import Text from '@components/text'
import Background from '@components/background'

storyblokInit({ components: { section: Section, text: Text, background: Background } })

const IMAGE = 'https://a.storyblok.com/f/311109/2540x1693/9b9a1f9ebc/camera.jpg'

const section = (id: string, title: string, background: Record<string, unknown> = {}) => ({
  _uid: `s-${id || 'default'}`,
  component: 'section',
  id,
  dark: true,
  contents: [
    { _uid: `b-${id}`, component: 'background', image: { filename: IMAGE, alt: '', focus: '1000x400:1001x401' }, ...background },
    { _uid: `t-${id}`, component: 'text', title: `# ${title}`, text_style: 'cover', font: 'sans' },
  ],
})

const blok = {
  _uid: 'cover',
  component: 'cover',
  contents: [section('', 'Interior design')],
  versions: [section('mobili', 'Quel segnale si chiama interior design.', { overlay: 'bottom' })],
}

const render = (choice: CoverChoice) =>
  renderToString(h(CoverContext.Provider, { value: choice }, h(Cover, { blok })))

describe('Copertina', () => {
  it('senza codice mostra la predefinita', () => {
    const html = render({})
    expect(html).toContain('Interior design')
    expect(html).not.toContain('Quel segnale')
  })

  it('con il codice mostra solo la versione', () => {
    const html = render({ code: 'mobili' })
    expect(html).toContain('Quel segnale si chiama interior design.')
    expect(html).not.toContain('>Interior design<')
  })

  it('nelle creatività dà i codici allo script', () => {
    expect(render({ creative: true })).toContain('data-cover-codes="mobili"')
    expect(render({})).not.toContain('data-cover-codes')
  })

  it('titolo grande in bastoni, velatura scelta', () => {
    const html = render({ code: 'mobili' })
    expect(html).toContain('type-cover')
    expect(html).toContain('font-sans')
    expect(html).toContain('bg-gradient-to-t')
  })
})

describe('Sfondo', () => {
  it('scarica una sola immagine: ritaglio verticale sul punto focale per i telefoni', () => {
    const html = render({})
    expect(html).toContain('<picture>')
    expect(html).toContain('media="(max-width: 767px)"')
    expect(html).toContain('/m/480x640/filters:quality(70):focal(1000x400:1001x401)')
    expect(html).toContain('/m/1920x0/filters:quality(70)')
  })

  it('il campo Posizione sposta il ritaglio del telefono e la posizione da tablet e computer', () => {
    const html = renderToString(
      h(Background, { blok: { _uid: 'b', component: 'background', image: { filename: IMAGE }, focus: '50 30 / 20 40 / 80 60' } as any })
    )
    expect(html).toContain('focal(1270x508:1271x509)')
    expect(html).toContain('--focus-tablet:20% 40%')
    expect(html).toContain('--focus-desktop:80% 60%')
  })
})

describe('Mostra in', () => {
  const both = {
    ...blok,
    contents: [
      {
        ...section('', 'x'),
        contents: [
          { _uid: 'ad', component: 'text', title: '# Sposti sempre i mobili?', show_in: 'ad' },
          { _uid: 'pg', component: 'text', title: '# Quel segnale si chiama interior design.', show_in: 'page' },
        ],
      },
    ],
  }
  const renderBoth = (choice: CoverChoice) =>
    renderToString(h(CoverContext.Provider, { value: choice }, h(Cover, { blok: both })))

  it('nella pagina il testo della pagina, nella creatività quello dell\'annuncio', () => {
    expect(renderBoth({})).toContain('Quel segnale')
    expect(renderBoth({})).not.toContain('Sposti sempre')
    expect(renderBoth({ creative: true })).toContain('Sposti sempre')
    expect(renderBoth({ creative: true })).not.toContain('Quel segnale')
  })
})
