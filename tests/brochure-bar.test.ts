import { expect, it } from 'vitest'
import { firstBrochureForm, hasBrochureBar } from '@modules/brochure-bar'

const form = (_uid: string, tracking?: string, alias?: unknown) => ({ component: 'form', _uid, tracking, alias })
const page = (...forms: unknown[]) => [
  { component: 'cover', _uid: 'c', contents: [] },
  { component: 'section', _uid: 's', contents: [{ component: 'wrapper', _uid: 'w', contents: forms }] },
]

it('la barra compare solo sulla pagina Interior Design', () => {
  expect(hasBrochureBar('/corsi/interior-design')).toBe(true)
  expect(hasBrochureBar('/corsi/interior-design/?utm_content=muro#corso')).toBe(true)
  expect(hasBrochureBar('/corsi/interior-design-arredo')).toBe(false)
  expect(hasBrochureBar('/')).toBe(false)
})

it('usa il primo modulo brochure e salta gli altri moduli', () => {
  expect(firstBrochureForm(page(form('info', 'info'), form('uno', 'brochure'), form('due', 'brochure')))?._uid).toBe('uno')
})

it('legge il tracking anche dal modulo collegato', () => {
  const alias = { uuid: 'x', name: 'b', slug: 'b', full_slug: 'b', content: { component: 'form', _uid: 'a', tracking: 'brochure' } }
  expect(firstBrochureForm(page(form('f', undefined, alias)))?._uid).toBe('f')
})

it('senza modulo brochure non c’è barra', () => {
  expect(firstBrochureForm(page(form('info', 'info')))).toBeNull()
  expect(firstBrochureForm(undefined)).toBeNull()
})
