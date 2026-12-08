import type { Text as TextBlok } from '@types'
import { Typography } from './typography'
import { storyblokEditable } from '@storyblok/react'
import { compiler } from 'markdown-to-jsx'
import { tv } from 'tailwind-variants'
import { useState } from 'react'
import { textSize, textStyle } from '@components/ui/text-styles'
import { devices, hideOnClasses, showOnClasses } from '@modules/block-fields'
import { blokWidths, gridBaseClass, widthList, wrapperWidthClasses } from '@components/ui/wrapper-width'

// Definizioni type-safe per Tailwind Variants
type JustifyVariant = 'right' | 'center' | 'left'
type OrderVariant = '1' | '2' | '3' | '4' | '5' | '6'
type WidthVariant = '1/4' | '1/3' | '1/2' | '2/3' | '3/4' | '1/1'

interface TextComponentProps {
  blok: TextBlok
  parent?: string
}

// 1. Definisci il tipo esatto atteso da Typography
type ThemeVariant = 'primary' | 'secondary' | 'dark' | 'light' | undefined;

export default function Text({ blok, parent }: TextComponentProps) {
  // Larghezze per dispositivo (campi nuovi) o dal vecchio campo Larghezza
  const widths = blokWidths(blok as any)
  const widthItems = widthList(widths)

  // 2. Sanifica il dato di Storyblok: se è una stringa vuota, diventa undefined
  const typography = {
    theme: (blok.theme === "" ? undefined : blok.theme) as ThemeVariant,
    font: blok.font === 'sans' ? ('sans' as const) : undefined,
  };

  // Dimensione (campo nuovo, scala fluida) o la vecchia combinazione "Dimensioni"; vuoto = misure di sempre
  const size = textSize(blok.size)
  const style = size ? undefined : textStyle(blok.text_style)

  // Compatta: sui dispositivi scelti solo il titolo, la descrizione si apre con "Leggi di più"
  const compact = devices(blok.compact)
  const [open, setOpen] = useState(false)
  const hasTitle = typeof blok.title === 'string' && blok.title.trim() !== ''
  const folded = compact.length > 0 && hasTitle && !open

  // 1. Parsing super-sicuro per il campo "hide" (previene crash se undefined)
  const hideOptions = Array.isArray(blok.hide)
    ? blok.hide
    : typeof blok.hide === 'string'
      ? [blok.hide]
      : []

  const hideAll = hideOptions.includes('all')
  const hideTitle = hideAll || hideOptions.includes('title')
  const hideDescription = hideAll || hideOptions.includes('description')

  const orderAttr = blok.order ? (blok.order.toString() as OrderVariant) : undefined
  // Inside a Wrapper (flex) the grid col-span does nothing: width comes from wrapperWidthClasses
  const isWrapperChild = parent === 'wrapper'

  return (
    <article
      key={blok._uid}
      className={textClasses({
        order: orderAttr,
        justify: blok.justify as JustifyVariant | undefined,
        fluid: !!size,
        sm: isWrapperChild ? undefined : (widthItems[0] as WidthVariant | undefined),
        md: isWrapperChild ? undefined : (widthItems[1] as WidthVariant | undefined),
        lg: isWrapperChild ? undefined : (widthItems[2] as WidthVariant | undefined),
        xl: isWrapperChild ? undefined : (widthItems[3] as WidthVariant | undefined),
        class: isWrapperChild ? wrapperWidthClasses(widths) : gridBaseClass(widths),
      })}
      {...storyblokEditable(blok as any)}
    >
      {/* 2. Rendering diretto invece di componenti annidati, elimina problemi di unmount/remount */}
      {typeof blok.title === 'string' && blok.title.trim() !== '' ? (
        <div className={titleClasses({ hide: hideTitle })}>
          {compiler(blok.title, {
            wrapper: null,
            overrides: Typography({ ...typography, heading: style?.title, levels: size?.headings }),
          })}
        </div>
      ) : null}

      {typeof blok.description === 'string' && blok.description.trim() !== '' ? (
        <div
          id={`${blok._uid}-description`}
          className={descriptionClasses({
            hide: hideDescription,
            spacing: (['sm', 'md', 'lg'] as const).find((value) => value === blok.spacing),
            readable: typography.font === 'sans',
            class: folded ? hideOnClasses(compact) : undefined,
          })}
        >
          {compiler(blok.description, {
            wrapper: null,
            overrides: Typography({ ...typography, size: style?.description, body: size?.body }),
          })}
        </div>
      ) : null}

      {folded && typeof blok.description === 'string' && blok.description.trim() !== '' && (
        <button
          type="button"
          aria-expanded={false}
          aria-controls={`${blok._uid}-description`}
          onClick={() => setOpen(true)}
          className={`hidden self-start underline underline-offset-4 decoration-1 type-body font-semibold ${showOnClasses(compact)}`}
        >
          Leggi di più
        </button>
      )}
    </article>
  )
}

// wrapper: null above: the markdown blocks are direct children, so space-y-2
// spaces them (with markdown's own wrapper div they touched)
const titleClasses = tv({
  // Aggiunto relative z-10 per tenerlo sopra al backdrop-blur della descrizione
  base: 'space-y-2 relative z-10',
  variants: {
    hide: {
      true: 'hidden sm:block',
    },
  },
})

const descriptionClasses = tv({
  base: 'space-y-2 text-description-blur',
  variants: {
    // Spaziatura tra i paragrafi, in proporzione alla misura del testo
    spacing: {
      sm: 'space-y-[0.5em]',
      md: 'space-y-[1em]',
      lg: 'space-y-[1.75em]',
    },
    // Con Sans il testo è in Playfair: righe non più lunghe di 70 caratteri
    readable: {
      true: 'max-w-[70ch]',
    },
    hide: {
      true: 'hidden sm:block',
    },
  },
})

const textClasses = tv({
  base: 'flex-1 flex flex-col align-stretch gap-2 lg:gap-4 col-span-12 min-w-32 text-left sm:order-none',
  variants: {
    // Dimensione con la scala fluida: le misure seguono la larghezza del blocco
    fluid: {
      true: 'text-fluid',
    },
    justify: {
      right: 'sm:text-right',
      center: 'sm:text-center',
      left: 'sm:text-left',
    },
    order: {
      '1': '-order-1',
      '2': '-order-2',
      '3': '-order-3',
      '4': '-order-4',
      '5': '-order-5',
      '6': '-order-6',
    },
    sm: {
      '1/4': 'sm:col-span-3',
      '1/3': 'sm:col-span-4',
      '1/2': 'sm:col-span-6',
      '2/3': 'sm:col-span-8',
      '3/4': 'sm:col-span-9',
      '1/1': 'sm:col-span-12',
    },
    md: {
      '1/4': 'md:col-span-3',
      '1/3': 'md:col-span-4',
      '1/2': 'md:col-span-6',
      '2/3': 'md:col-span-8',
      '3/4': 'md:col-span-9',
      '1/1': 'md:col-span-12',
    },
    lg: {
      '1/4': 'lg:col-span-3',
      '1/3': 'lg:col-span-4',
      '1/2': 'lg:col-span-6',
      '2/3': 'lg:col-span-8',
      '3/4': 'lg:col-span-9',
      '1/1': 'lg:col-span-12',
    },
    xl: {
      '1/4': 'xl:col-span-3',
      '1/3': 'xl:col-span-4',
      '1/2': 'xl:col-span-6',
      '2/3': 'xl:col-span-8',
      '3/4': 'xl:col-span-9',
      '1/1': 'xl:col-span-12',
    },
  },
})