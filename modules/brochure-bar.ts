import type { ExtendedFormBlok } from '@components/form'
import { normalizeTracking } from '@modules/brevo-events'
import { isStoryResolved } from '@modules/relations'

/**
 * Pagine che sul telefono tengono "Richiedi la brochure" fisso in basso, come la
 * barra delle pagine corso. Servono qui le pagine di presentazione usate dalle
 * campagne, dove il primo pulsante della brochure arriva dopo due schermate.
 */
export const BROCHURE_BAR_PAGES = ['/corsi/interior-design']

export function hasBrochureBar(path: string): boolean {
  return BROCHURE_BAR_PAGES.includes(path.split(/[?#]/)[0].replace(/\/+$/, ''))
}

/** Cosa si trova nella brochure, scritto sopra il pulsante della barra. */
export const BROCHURE_CONTENTS = 'Programma, frequenza e retta del corso'

/** Il primo modulo brochure della pagina, nell'ordine in cui si legge. */
export function firstBrochureForm(blocks: unknown): ExtendedFormBlok | null {
  if (Array.isArray(blocks)) {
    for (const block of blocks) {
      const found = firstBrochureForm(block)
      if (found) return found
    }
    return null
  }
  if (!blocks || typeof blocks !== 'object') return null
  const block = blocks as Record<string, unknown>
  if (block.component === 'form') {
    const form = block as unknown as ExtendedFormBlok
    const alias = isStoryResolved<ExtendedFormBlok>(form.alias) ? form.alias.content : null
    return normalizeTracking(form.tracking || alias?.tracking) === 'brochure' ? form : null
  }
  return firstBrochureForm(Object.values(block).filter(Array.isArray))
}
