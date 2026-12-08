/**
 * Campi comuni dei blocchi, nella forma decisa con Miia il 05/12/2026
 * (doc "Blocchi del sito, schede e campi").
 *
 * Le scelte per dispositivo stanno in un solo campo a scelta multipla e
 * contano per posizione: la prima vale per il telefono, la seconda per il
 * tablet, la terza per il computer. Se ne mancano vale l'ultima scelta.
 * Storyblok salva le scelte nell'ordine in cui si cliccano (provato il 06/12).
 */

/** Telefono sotto 768px, tablet da 768 a 1023px, computer da 1024px (md e lg di Tailwind). */
export type Device = 'phone' | 'tablet' | 'desktop'
export const DEVICES: Device[] = ['phone', 'tablet', 'desktop']

/**
 * Valori per telefono, tablet e computer da un campo a scelta multipla:
 * le scelte mancanti prendono l'ultima, un campo vuoto dà undefined.
 * Solo i valori ammessi contano, gli altri si saltano.
 */
export function perDevice<T extends string>(
  value: unknown,
  allowed: readonly T[]
): Record<Device, T> | undefined {
  const list = (Array.isArray(value) ? value : []).filter((item): item is T =>
    allowed.includes(item as T)
  )
  if (list.length === 0) return undefined
  const at = (index: number) => list[Math.min(index, list.length - 1)]
  return { phone: at(0), tablet: at(1), desktop: at(2) }
}

/** Dispositivi scelti in un campo come "Nascondi su" o "Compatta". */
export function devices(value: unknown): Device[] {
  return (Array.isArray(value) ? value : []).filter((item): item is Device =>
    DEVICES.includes(item as Device)
  )
}

// Classi scritte per intero, perché Tailwind le trovi nel codice
const HIDE_ON: Record<Device, string> = {
  phone: 'max-md:hidden',
  tablet: 'md:max-lg:hidden',
  desktop: 'lg:hidden',
}

const SHOW_ON: Record<Device, string> = {
  phone: 'max-md:inline-flex',
  tablet: 'md:max-lg:inline-flex',
  desktop: 'lg:inline-flex',
}

/** Classi che mostrano un elemento (nascosto di base) solo sui dispositivi scelti. */
export function showOnClasses(value: unknown): string {
  return devices(value)
    .map((device) => SHOW_ON[device])
    .join(' ')
}

/** Classi di "Nascondi su": il blocco sparisce solo sui dispositivi scelti. */
export function hideOnClasses(value: unknown): string {
  return devices(value)
    .map((device) => HIDE_ON[device])
    .join(' ')
}

interface Reorderable {
  _uid?: string
  reorder?: unknown
}

/**
 * Riordino relativo sul telefono. +1 sposta il blocco dopo quello che lo
 * segue, +2 dopo i due successivi, -1 prima di quello che lo precede.
 * Vuoto o 0 lo lascia dov'è. Se due blocchi finiscono nello stesso posto
 * vince l'ordine dell'editor.
 *
 * Restituisce la posizione sul telefono di ogni blocco (per _uid), oppure
 * undefined se nessun blocco del gruppo usa il campo: in quel caso valgono
 * ancora i vecchi valori di "Riordino mobile".
 */
export function phoneOrder(items: Reorderable[]): Map<string, number> | undefined {
  const moves = items.map((item) => {
    const value = Number(item.reorder)
    return Number.isFinite(value) ? Math.trunc(value) : 0
  })
  if (moves.every((move) => move === 0)) return undefined

  const last = items.length - 1
  const keyed = items.map((item, index) => {
    const move = moves[index]
    const target = Math.max(0, Math.min(last, index + move))
    // Dopo il blocco di arrivo se va avanti, prima se va indietro
    const key = move > 0 ? target + 0.5 : move < 0 ? target - 0.5 : index
    return { uid: item._uid || String(index), key, index }
  })
  keyed.sort((a, b) => a.key - b.key || a.index - b.index)
  return new Map(keyed.map((item, position) => [item.uid, position]))
}

export interface FocusPoint {
  x: number
  y: number
}

/**
 * Campo "Posizione" dello Sfondo: due numeri da 0 a 100 per dispositivo,
 * quanto a destra e quanto in basso sta il punto da tenere in vista, con i
 * dispositivi separati da una barra ("50 30 / 70 50"). I dispositivi
 * mancanti prendono l'ultimo. Testo vuoto o sbagliato: undefined.
 */
export function parseFocus(value: unknown): Record<Device, FocusPoint> | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  const points: FocusPoint[] = []
  for (const group of value.split('/')) {
    const numbers = group.trim().split(/\s+/).map(Number)
    if (numbers.length !== 2 || numbers.some((n) => !Number.isFinite(n))) return undefined
    const [x, y] = numbers.map((n) => Math.max(0, Math.min(100, n)))
    points.push({ x, y })
  }
  if (points.length === 0 || points.length > 3) return undefined
  const at = (index: number) => points[Math.min(index, points.length - 1)]
  return { phone: at(0), tablet: at(1), desktop: at(2) }
}

/**
 * Punto focale scelto negli asset di Storyblok ("x1:y1-x2:y2" in pixel),
 * in percentuale della foto. La larghezza e l'altezza sono nel nome del file
 * (/f/<space>/<w>x<h>/...).
 */
export function assetFocus(filename: unknown, focus: unknown): FocusPoint | undefined {
  if (typeof filename !== 'string' || typeof focus !== 'string') return undefined
  const size = filename.match(/\/(\d+)x(\d+)\//)
  const box = focus.match(/^(\d+)x(\d+):(\d+)x(\d+)$/)
  if (!size || !box) return undefined
  const [width, height] = [Number(size[1]), Number(size[2])]
  const [x1, y1, x2, y2] = box.slice(1).map(Number)
  if (!width || !height) return undefined
  return {
    x: Math.round(((x1 + x2) / 2 / width) * 100),
    y: Math.round(((y1 + y2) / 2 / height) * 100),
  }
}

/**
 * Punto in percentuale come punto focale di Storyblok ("x:y" in pixel), per
 * ritagliare la foto attorno a quel punto. Serve la misura nel nome del file.
 */
export function focusString(filename: unknown, point: FocusPoint): string | undefined {
  if (typeof filename !== 'string') return undefined
  const size = filename.match(/\/(\d+)x(\d+)\//)
  if (!size) return undefined
  const x = Math.round((point.x / 100) * Number(size[1]))
  const y = Math.round((point.y / 100) * Number(size[2]))
  return `${x}x${y}:${x + 1}x${y + 1}`
}

/** Posizione CSS (object-position) di un punto in percentuale. */
export const objectPosition = (point: FocusPoint) => `${point.x}% ${point.y}%`
