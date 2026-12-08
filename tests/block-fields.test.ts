import { describe, expect, it } from 'vitest'
import {
  assetFocus,
  focusString,
  hideOnClasses,
  parseFocus,
  perDevice,
  phoneOrder,
  showOnClasses,
} from '@modules/block-fields'
import { blokWidths } from '@components/ui/wrapper-width'
import { veilOf } from '@components/ui/veil'

const sizes = ['fill', 'sm', 'md'] as const

describe('scelte per dispositivo', () => {
  it('assegna le scelte a telefono, tablet e computer in ordine', () => {
    expect(perDevice(['fill', 'sm', 'md'], sizes)).toEqual({ phone: 'fill', tablet: 'sm', desktop: 'md' })
  })

  it('con meno scelte i dispositivi mancanti prendono l\'ultima', () => {
    expect(perDevice(['sm'], sizes)).toEqual({ phone: 'sm', tablet: 'sm', desktop: 'sm' })
    expect(perDevice(['fill', 'sm'], sizes)).toEqual({ phone: 'fill', tablet: 'sm', desktop: 'sm' })
  })

  it('campo vuoto o valori sconosciuti: niente scelta', () => {
    expect(perDevice([], sizes)).toBeUndefined()
    expect(perDevice(undefined, sizes)).toBeUndefined()
    expect(perDevice(['xxl'], sizes)).toBeUndefined()
  })
})

describe('Larghezza', () => {
  it('il campo nuovo vince sui vecchi, con Auto come intera', () => {
    expect(blokWidths({ widths: ['auto', '1/2', '1/1'], width: ['1/3'] })).toEqual({ base: '1/1', md: '1/2', lg: '1/1' })
    expect(blokWidths({ widths: ['1/2'] })).toEqual({ base: '1/2', md: '1/2', lg: '1/2' })
  })

  it('campo nuovo vuoto: valgono i campi di prima', () => {
    expect(blokWidths({ widths: [], width_mobile: '1/2' })).toEqual({ base: '1/2', md: undefined, lg: undefined, xl: undefined })
    expect(blokWidths({ width: ['1/3', '1/2'] })).toEqual({ sm: '1/3', md: '1/2', lg: undefined, xl: undefined })
  })
})

describe('Nascondi su e Compatta', () => {
  it('nasconde solo sui dispositivi scelti', () => {
    expect(hideOnClasses(['phone', 'desktop'])).toBe('max-md:hidden lg:hidden')
    expect(hideOnClasses([])).toBe('')
  })

  it('il pulsante Leggi di più si vede solo dove il testo è compatto', () => {
    expect(showOnClasses(['tablet'])).toBe('md:max-lg:inline-flex')
  })
})

describe('Riordino relativo sul telefono', () => {
  const items = (...moves: Array<number | string | undefined>) => moves.map((reorder, i) => ({ _uid: `b${i}`, reorder }))
  const order = (map?: Map<string, number>) =>
    map ? Array.from(map.entries()).sort((a, b) => a[1] - b[1]).map(([uid]) => uid) : undefined

  it('+1 sposta dopo il blocco che segue, -1 prima di quello che precede', () => {
    expect(order(phoneOrder(items(1, 0, 0)))).toEqual(['b1', 'b0', 'b2'])
    expect(order(phoneOrder(items(0, 0, -1)))).toEqual(['b0', 'b2', 'b1'])
    expect(order(phoneOrder(items('2', '', '')))).toEqual(['b1', 'b2', 'b0'])
  })

  it('non esce dal gruppo', () => {
    expect(order(phoneOrder(items(0, 5)))).toEqual(['b0', 'b1'])
    expect(order(phoneOrder(items(-3, 0)))).toEqual(['b0', 'b1'])
  })

  it('senza riordino in nessun blocco valgono i valori di prima', () => {
    expect(phoneOrder(items(undefined, '', 0))).toBeUndefined()
  })
})

describe('Posizione dello Sfondo', () => {
  it('legge due numeri per dispositivo, separati da una barra', () => {
    expect(parseFocus('50 30 / 70 50')).toEqual({
      phone: { x: 50, y: 30 },
      tablet: { x: 70, y: 50 },
      desktop: { x: 70, y: 50 },
    })
    expect(parseFocus(' 20 80 ')?.desktop).toEqual({ x: 20, y: 80 })
  })

  it('testo vuoto o sbagliato: vale il punto focale', () => {
    expect(parseFocus('')).toBeUndefined()
    expect(parseFocus('50')).toBeUndefined()
    expect(parseFocus('a b')).toBeUndefined()
    expect(parseFocus('120 -5')).toEqual(expect.objectContaining({ phone: { x: 100, y: 0 } }))
  })

  it('converte il punto focale degli asset in percentuale e ritorno', () => {
    const file = 'https://a.storyblok.com/f/311109/2000x1000/abc/foto.jpg'
    expect(assetFocus(file, '1000x250:1002x252')).toEqual({ x: 50, y: 25 })
    expect(focusString(file, { x: 50, y: 25 })).toBe('1000x250:1001x251')
    expect(assetFocus(file, '')).toBeUndefined()
  })
})

describe('Velatura', () => {
  it('campi nuovi: forma, copertura e sfocatura', () => {
    expect(veilOf({ effect: 'center', veil: 'low', blur: 'high' })).toEqual({ effect: 'center', amount: 'low', blur: 'high' })
  })

  it('campi nuovi vuoti: la vecchia velatura, piena come oggi', () => {
    expect(veilOf({})).toEqual({ effect: 'left', amount: 'high', blur: undefined })
    expect(veilOf({ overlay: 'bottom' })?.effect).toBe('bottom')
    expect(veilOf({ overlay: 'none' })).toBeNull()
  })
})
