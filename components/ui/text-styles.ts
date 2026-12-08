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
 * Dimensione del Testo (campo "size", 05/12/2026): Grande, Media o Piccola,
 * dalla scala fluida di styles/globals.css (.text-fluid). Il titolo h1 prende
 * la misura della dimensione e h2, h3 scendono di un passo ciascuno.
 * Vuoto: le misure di sempre, con il titolo che segue il livello (#, ##, ###).
 */
export type TextSize = 'lg' | 'md' | 'sm'

export interface TextSizeClasses {
  headings: { h1: string; h2: string; h3: string; h4: string; h5: string; h6: string }
  body: string
}

export const TEXT_SIZES: Record<TextSize, TextSizeClasses> = {
  lg: {
    headings: { h1: 'type-step-6', h2: 'type-step-5', h3: 'type-step-4', h4: 'type-step-3', h5: 'type-step-2', h6: 'type-step-2' },
    body: 'type-step-1',
  },
  md: {
    headings: { h1: 'type-step-4', h2: 'type-step-3', h3: 'type-step-2', h4: 'type-step-2', h5: 'type-step-1', h6: 'type-step-1' },
    body: 'type-step-0',
  },
  sm: {
    headings: { h1: 'type-step-2', h2: 'type-step-1', h3: 'type-step-1', h4: 'type-step-0', h5: 'type-step-0', h6: 'type-step-0' },
    body: 'type-step-small',
  },
}

export function textSize(value?: string): TextSizeClasses | undefined {
  return value && value in TEXT_SIZES ? TEXT_SIZES[value as TextSize] : undefined
}
