/**
 * Size combinations of the Text block, chosen with its "Dimensioni" field
 * (text_style in Storyblok): one choice sets the size of title and description
 * together. The classes are the text scale of styles/globals.css.
 *
 * Without a choice the title keeps the size of its markdown level (#, ##, ...)
 * and the description keeps the body size.
 */
export type TextStyle = 'cover' | 'highlight' | 'standard' | 'section' | 'compact'

interface TextStyleClasses {
  // Replaces the size class of every heading in the title
  title: string
  // Paragraph size of the description (Typography "size"); undefined = body
  description?: 'small' | 'large'
}

export const TEXT_STYLES: Record<TextStyle, TextStyleClasses> = {
  cover: { title: 'type-cover', description: 'large' },
  highlight: { title: 'type-display', description: 'large' },
  standard: { title: 'type-title-2' },
  section: { title: 'type-title-3' },
  compact: { title: 'type-title-4', description: 'small' },
}

export function textStyle(value?: string): TextStyleClasses | undefined {
  return value && value in TEXT_STYLES ? TEXT_STYLES[value as TextStyle] : undefined
}

/**
 * Dimensione del Testo (campo "size"): Grande, Media o Piccola. Seguono lo
 * schermo come le misure di sempre (08/12/2026): Grande un passo sopra il
 * vuoto, Media uguale, Piccola un passo sotto, h2 e h3 scendono di un passo.
 * In una colonna stretta i titoli grandi si riducono (.text-fluid).
 * Vuoto: le misure di sempre, con il titolo che segue il livello (#, ##, ###).
 */
export type TextSize = 'lg' | 'md' | 'sm'

export interface TextSizeClasses {
  headings: { h1: string; h2: string; h3: string; h4: string; h5: string; h6: string }
  body: string
}

export const TEXT_SIZES: Record<TextSize, TextSizeClasses> = {
  // Un passo sopra il vuoto: h1 grande come una copertina
  lg: {
    headings: { h1: 'type-cover', h2: 'type-display', h3: 'type-title-1', h4: 'type-title-2', h5: 'type-title-3', h6: 'type-title-3' },
    body: 'type-body-lg',
  },
  // Le stesse misure del vuoto
  md: {
    headings: { h1: 'type-display', h2: 'type-title-1', h3: 'type-title-2', h4: 'type-title-4', h5: 'type-subtitle', h6: 'type-subtitle' },
    body: 'type-body',
  },
  // Un passo sotto il vuoto
  sm: {
    headings: { h1: 'type-title-2', h2: 'type-title-3', h3: 'type-title-4', h4: 'type-subtitle', h5: 'type-subtitle', h6: 'type-subtitle' },
    body: 'type-body-sm',
  },
}

export function textSize(value?: string): TextSizeClasses | undefined {
  return value && value in TEXT_SIZES ? TEXT_SIZES[value as TextSize] : undefined
}
