import { expect, it } from 'vitest'
import { brochureForms, nearestForm } from '@modules/brochure-bar'

const form = (_uid: string, tracking?: string, alias?: unknown) => ({ component: 'form', _uid, tracking, alias })
const page = (...forms: unknown[]) => [
  { component: 'cover', _uid: 'c', contents: [] },
  { component: 'section', _uid: 's', contents: [{ component: 'wrapper', _uid: 'w', contents: forms }] },
]

it('trova i moduli brochure in ordine e salta gli altri moduli', () => {
  const forms = brochureForms(page(form('info', 'info'), form('uno', 'brochure'), form('due', 'brochure')))
  expect(forms.map((f) => f._uid)).toEqual(['uno', 'due'])
})

it('legge il tracking anche dal modulo collegato', () => {
  const alias = { uuid: 'x', name: 'b', slug: 'b', full_slug: 'b', content: { component: 'form', _uid: 'a', tracking: 'brochure' } }
  expect(brochureForms(page(form('f', undefined, alias))).map((f) => f._uid)).toEqual(['f'])
})

it('senza modulo brochure non c’è barra', () => {
  expect(brochureForms(page(form('info', 'info')))).toEqual([])
  expect(brochureForms(undefined)).toEqual([])
})

it('sceglie il modulo più vicino al centro dello schermo', () => {
  const near = (uno: number, due: number) =>
    nearestForm([{ uid: 'uno', top: uno, bottom: uno + 40 }, { uid: 'due', top: due, bottom: due + 40 }], 600)
  expect(near(1500, 4000)).toEqual({ uid: 'uno', visible: false })
  expect(near(-1600, 900)).toEqual({ uid: 'due', visible: false })
  expect(near(300, 2800)).toEqual({ uid: 'uno', visible: true })
  expect(nearestForm([], 600)).toEqual({ uid: null, visible: false })
})
