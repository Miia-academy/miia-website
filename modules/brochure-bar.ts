import type { ExtendedFormBlok } from '@components/form'
import { normalizeTracking } from '@modules/brevo-events'
import { isStoryResolved } from '@modules/relations'

/**
 * Barra brochure fissa in basso, solo sul telefono. Si accende dalle
 * impostazioni della pagina in Storyblok ("Mostra la barra brochure") e mostra
 * il pulsante del modulo brochure più vicino a quello che si sta leggendo.
 */

/** Attributo dei pulsanti dei moduli, con cui la barra li ritrova nella pagina. */
export const FORM_ATTRIBUTE = 'data-form'

/** I moduli brochure della pagina, nell'ordine in cui si leggono. */
export function brochureForms(blocks: unknown): ExtendedFormBlok[] {
  if (Array.isArray(blocks)) return blocks.flatMap(brochureForms)
  if (!blocks || typeof blocks !== 'object') return []
  const block = blocks as Record<string, unknown>
  if (block.component === 'form') {
    const form = block as unknown as ExtendedFormBlok
    const alias = isStoryResolved<ExtendedFormBlok>(form.alias) ? form.alias.content : null
    return normalizeTracking(form.tracking || alias?.tracking) === 'brochure' ? [form] : []
  }
  return brochureForms(Object.values(block).filter(Array.isArray))
}

/** Dove sta sullo schermo il pulsante di un modulo (distanze dal bordo alto della finestra). */
export interface FormPosition {
  uid: string
  top: number
  bottom: number
}

/**
 * Il modulo più vicino al centro dello schermo e se il suo pulsante, o quello di
 * un altro modulo brochure, si vede già: in quel caso la barra si nasconde.
 */
export function nearestForm(positions: FormPosition[], height: number): { uid: string | null; visible: boolean } {
  const middle = height / 2
  let uid: string | null = null
  let best = Infinity
  for (const position of positions) {
    const distance = Math.abs((position.top + position.bottom) / 2 - middle)
    if (distance < best) {
      best = distance
      uid = position.uid
    }
  }
  return { uid, visible: positions.some(({ top, bottom }) => top >= 0 && bottom <= height) }
}
