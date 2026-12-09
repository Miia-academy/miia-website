import type { Background as BackgroundBlok, Wrapper as WrapperBlok } from '@types'
import { StoryblokComponent, storyblokEditable } from '@storyblok/react'
import { tv } from 'tailwind-variants'
import { BlockVisibility } from '@components/block-visibility'
import { Veil, veilOf } from '@components/ui/veil'
import { phoneOrder } from '@modules/block-fields'
import { blokWidths, gridBaseClass, widthList, wrapperWidthClasses } from '@components/ui/wrapper-width'

// Tipizzazioni strette per Tailwind Variants
type OrderVariant = 'none' | '1' | '2' | '3' | '4' | '5' | '6'
type WidthVariant = '1/4' | '1/3' | '1/2' | '2/3' | '3/4' | '1/1' | undefined
type SpacingVariant = 'none' | 'sm' | 'md' | 'lg'
type AlignVariant = 'start' | 'center' | 'end' | 'stretch'
const SPACINGS: SpacingVariant[] = ['none', 'sm', 'md', 'lg']
const ALIGNS: AlignVariant[] = ['start', 'center', 'end', 'stretch']
// Riquadro: bordo, sfondo, forma e ombra del contenitore
type FrameBorder = 'thin' | 'thick' | 'dashed'
type FrameFill = 'theme' | 'primary' | 'secondary' | 'light' | 'dark'
type FrameShape = 'rounded' | 'radius'
type FrameShadow = 'low' | 'medium' | 'high'
const pick = <T extends string>(value: unknown, list: readonly T[]): T | undefined =>
  list.includes(value as T) ? (value as T) : undefined

interface WrapperComponentProps {
  blok: WrapperBlok
  theme?: 'dark' | 'light'
  parent?: string
  onBackground?: boolean
}

export default function Wrapper({ blok, theme, parent, onBackground }: WrapperComponentProps) {
  // Larghezze per dispositivo (campi nuovi) o dal vecchio campo Larghezza
  const widths = blokWidths(blok as any)
  const widthItems = widthList(widths)
  // 1. Protection Fallback: gestiamo array undefined dal CMS
  const rawContents = blok.contents || []

  // 2. Separiamo lo sfondo dagli altri elementi figli
  const background = rawContents.find(
    (content): content is BackgroundBlok => content.component === 'background'
  )
  const contents = rawContents.filter(
    (content: any) => content.component !== 'background'
  )

  const isCarouselChild = parent === 'carousel'
  // Inside another Wrapper (flex) the grid col-span does nothing: width comes from wrapperWidthClasses
  const isWrapperChild = parent === 'wrapper'
  const orderAttr: OrderVariant = blok.order
    ? (blok.order.toString() as OrderVariant)
    : 'none'

  // Disposizione: il campo nuovo, altrimenti la vecchia casella Orizontale
  const row = blok.direction ? blok.direction === 'horizontal' : !!blok.row
  // Tema: vuoto vuol dire come la sezione; cambia solo i colori dei contenuti, il fondo è nel Riquadro
  const ownTheme = blok.theme === 'dark' || blok.theme === 'light' ? blok.theme : undefined
  const childTheme = ownTheme ?? theme
  const spacing = SPACINGS.includes(blok.spacing as SpacingVariant) ? (blok.spacing as SpacingVariant) : 'md'
  const align = ALIGNS.includes(blok.align as AlignVariant) ? (blok.align as AlignVariant) : undefined
  // Riquadro (scheda nuova); la vecchia Tessera vale solo se il Riquadro è vuoto
  const frameBorder = pick<FrameBorder>(blok.frame_border, ['thin', 'thick', 'dashed'])
  const frameFill = pick<FrameFill>(blok.frame_fill, ['theme', 'primary', 'secondary', 'light', 'dark'])
  const frameShape = pick<FrameShape>(blok.frame_shape, ['rounded', 'radius'])
  const frameShadow = pick<FrameShadow>(blok.frame_shadow, ['low', 'medium', 'high'])
  const hasFrame = !!(frameBorder || frameFill || frameShape || frameShadow)
  const card = !hasFrame && !!blok.card
  // Riordino relativo sul telefono dei blocchi dentro
  const orders = phoneOrder(contents)
  // Sfondo con i campi nuovi di velatura; senza, la sfumatura di sempre
  const newVeil = !!background && !!(background.effect || background.veil || background.blur)

  // Giustifica: vuoto vuol dire come il contenitore o la sezione intorno (--ji), a sinistra se nessuno la sceglie
  const justifyKey = `${row ? 'justify' : 'items'}-${blok.justify || 'inherit'}`

  return (
    <div
      {...storyblokEditable(blok as any)}
      className={classes({
        order: orderAttr,
        smWidth: isWrapperChild ? undefined : (widthItems[0] as WidthVariant),
        mdWidth: isWrapperChild ? undefined : (widthItems[1] as WidthVariant),
        lgWidth: isWrapperChild ? undefined : (widthItems[2] as WidthVariant),
        xlWidth: isWrapperChild ? undefined : (widthItems[3] as WidthVariant),
        row,
        justify: justifyKey as any,
        spacing,
        rowAlign: row ? align : undefined,
        // Con lo sfondo, senza scelta, i contenuti stanno in basso come sempre
        columnAlign: row ? undefined : (align ?? (background ? 'end' : undefined)),
        ownTheme,
        card,
        padded: card || !!(frameBorder || frameFill || frameShadow),
        hasBackground: !!background,
        frameBorder,
        frameFill,
        frameShape,
        frameShadow,
        isCarouselChild,
        class: isWrapperChild ? wrapperWidthClasses(widths) : gridBaseClass(widths),
      })}
    >
      {/* Renderizziamo SOLO i contenuti (escluso il componente background) */}
      {contents.map((content: any) => (
        <BlockVisibility key={content._uid} blok={content} phoneOrder={orders?.get(content._uid)}>
          <StoryblokComponent
            blok={content}
            parent={blok.component}
            theme={childTheme}
            // Sfondo fotografico della sezione o del wrapper stesso: serve al vetro della fisarmonica
            onBackground={!!background || !!onBackground}
          />
        </BlockVisibility>
      ))}

      {/* Sfondo posizionato in overlay */}
      {!!background && (
        <>
          {newVeil ? (
            <Veil background={background} dark={(childTheme ?? 'dark') === 'dark'} />
          ) : (
            veilOf(background) && <div className={gradientClasses()} />
          )}
          <StoryblokComponent blok={background} />
        </>
      )}
    </div>
  )
}

const gradientClasses = tv({
  base: 'gradient absolute inset-0 bg-gradient-to-tr to-60% -z-10 from-dark mix-blend-multiply',
})

const classes = tv({
  // --gap is the fixed space between children, also used by their width (see wrapper-width.ts)
  base: 'col-span-12 flex flex-col gap-[--gap] min-h-12 sm:order-none items-start',
  variants: {
    // Spaziatura: lo spazio tra gli elementi (--gap), e quello interno se c'è un fondo
    spacing: {
      none: '[--gap:0px] [--pad:0px]',
      sm: '[--gap:0.25rem] sm:[--gap:0.5rem] md:[--gap:0.75rem] [--pad:0.75rem] md:[--pad:1rem]',
      md: '[--gap:0.5rem] sm:[--gap:1rem] md:[--gap:1.5rem] [--pad:1.25rem] md:[--pad:2rem]',
      lg: '[--gap:1rem] sm:[--gap:1.5rem] md:[--gap:2.5rem] [--pad:1.5rem] md:[--pad:3rem]',
    },
    padded: {
      true: 'p-[--pad]',
    },
    // Tema diverso dalla sezione: solo i colori dei contenuti, il fondo si sceglie nel Riquadro
    ownTheme: {
      dark: 'dark text-foreground',
      light: 'light text-foreground',
    },
    // Vecchia Tessera: vale solo se il Riquadro è vuoto
    card: {
      true: 'rounded-2xl bg-content2 shadow-small',
    },
    // Allinea: posizione verticale degli elementi
    rowAlign: {
      start: 'items-start',
      center: 'items-center',
      end: 'items-end',
      stretch: 'items-stretch',
    },
    columnAlign: {
      start: 'justify-start',
      center: 'justify-center',
      end: 'justify-end',
      stretch: '[&>*]:flex-1',
    },
    row: {
      // Solo in orizzontale gli elementi vanno a capo: in verticale, con un'altezza data
      // (Allinea Riempi della sezione), flex-wrap li metterebbe affiancati
      true: 'flex-row flex-wrap sm:max-md:col-span-12',
    },
    hasBackground: {
      // Uso della tecnica pseudo-element con inset negativo
      true: "relative aspect-4/3 shadow-inner z-0 rounded-xl p-3 md:p-6 overflow-hidden [&_article]:flex-none [&_article]:gap-1 [&_.text-description-blur]:relative [&_.text-description-blur]:z-0 [&_.text-description-blur]:w-fit [&_.text-description-blur]:max-w-full sm:[&_.text-description-blur]:[align-self:var(--ji,flex-start)] [&_.text-description-blur::before]:content-[''] [&_.text-description-blur::before]:absolute [&_.text-description-blur::before]:-inset-3 [&_.text-description-blur::before]:-z-10 [&_.text-description-blur::before]:backdrop-blur-sm [&_.text-description-blur::before]:rounded-3xl",
    },
    // Riquadro (dopo hasBackground, così la forma scelta vince sugli angoli dello sfondo)
    frameBorder: {
      thin: 'border border-foreground/25',
      thick: 'border-[3px] border-foreground/70',
      dashed: 'border-2 border-dashed border-foreground/40',
    },
    frameFill: {
      // Il fondo del tema del contenitore, o della sezione se il Tema è vuoto
      theme: 'bg-background',
      primary: 'bg-primary',
      secondary: 'bg-secondary',
      light: 'bg-white',
      dark: 'bg-[#232325]',
    },
    frameShape: {
      rounded: 'rounded-lg',
      radius: 'rounded-3xl',
    },
    frameShadow: {
      low: 'shadow-small',
      medium: 'shadow-medium',
      high: 'shadow-large',
    },
    // Giustifica: posizione orizzontale degli elementi e allineamento dei testi
    // (il testo lo eredita, a meno che il Testo non abbia la sua Giustifica)
    // --ji passa la scelta ai contenitori dentro che hanno Giustifica vuota
    justify: {
      'items-right': 'sm:items-end sm:text-right [--ji:flex-end]',
      'items-center': 'sm:items-center sm:text-center [--ji:center]',
      'items-left': 'sm:items-start sm:text-left [--ji:flex-start]',
      'items-inherit': 'sm:[align-items:var(--ji,flex-start)]',
      'justify-right': 'sm:justify-end sm:text-right [--ji:flex-end]',
      'justify-center': 'sm:justify-center sm:text-center [--ji:center]',
      'justify-left': 'sm:justify-start sm:text-left [--ji:flex-start]',
      'justify-inherit': 'sm:[justify-content:var(--ji,flex-start)]',
    },
    order: {
      none: 'order-none',
      '1': '-order-1',
      '2': '-order-2',
      '3': '-order-3',
      '4': '-order-4',
      '5': '-order-5',
      '6': '-order-6',
    },
    smWidth: {
      '1/4': 'sm:col-span-3',
      '1/3': 'sm:col-span-4',
      '1/2': 'sm:col-span-6',
      '2/3': 'sm:col-span-8',
      '3/4': 'sm:col-span-9',
      '1/1': 'sm:col-span-12',
    },
    mdWidth: {
      '1/4': 'md:col-span-3',
      '1/3': 'md:col-span-4',
      '1/2': 'md:col-span-6',
      '2/3': 'md:col-span-8',
      '3/4': 'md:col-span-9',
      '1/1': 'md:col-span-12',
    },
    lgWidth: {
      '1/4': 'lg:col-span-3',
      '1/3': 'lg:col-span-4',
      '1/2': 'lg:col-span-6',
      '2/3': 'lg:col-span-8',
      '3/4': 'lg:col-span-9',
      '1/1': 'lg:col-span-12',
    },
    xlWidth: {
      '1/4': 'xl:col-span-3',
      '1/3': 'xl:col-span-4',
      '1/2': 'xl:col-span-6',
      '2/3': 'xl:col-span-8',
      '3/4': 'xl:col-span-9',
      '1/1': 'xl:col-span-12',
    },
    isCarouselChild: {
      true: 'w-full',
    },
  },
  compoundVariants: [
    {
      isCarouselChild: true,
      smWidth: '1/2',
      class: 'md:w-1/2',
    },
    {
      isCarouselChild: true,
      smWidth: '1/3',
      class: 'md:w-1/3',
    },
    {
      isCarouselChild: true,
      smWidth: '1/4',
      class: 'md:w-1/2',
    },
    {
      isCarouselChild: true,
      smWidth: '2/3',
      class: 'md:w-2/3',
    },
  ],
})