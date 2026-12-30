// @vitest-environment jsdom
import Router from 'next/router'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { cameFromThisSite } from '@modules/navigation'

const setNavigation = (value: unknown) =>
  Object.defineProperty(window, 'navigation', { value, configurable: true })

beforeEach(() => window.history.replaceState({ key: 'arrivo' }, '', '/'))
afterEach(() => setNavigation(undefined))

test('con la Navigation API decide canGoBack', () => {
  setNavigation({ canGoBack: true })
  expect(cameFromThisSite()).toBe(true)
  setNavigation({ canGoBack: false })
  expect(cameFromThisSite()).toBe(false)
})

test('senza Navigation API: vero dopo un clic interno, falso sulla pagina di arrivo', () => {
  setNavigation(undefined)
  expect(cameFromThisSite()).toBe(false)

  // Next.js: evento di partenza, poi una voce nuova con la sua chiave (niente idx)
  Router.events.emit('routeChangeStart', '/blog/interior-design/post', { shallow: false })
  window.history.pushState({ key: 'post' }, '', '/blog/interior-design/post')
  expect(cameFromThisSite()).toBe(true)

  // Tornati con il browser alla pagina di arrivo
  window.history.replaceState({ key: 'arrivo' }, '', '/')
  expect(cameFromThisSite()).toBe(false)
})
