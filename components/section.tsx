import type { Background as BackgroundBlok, Section as SectionBlok } from '@types'
import { StoryblokComponent, storyblokEditable } from '@storyblok/react'
import { tv } from 'tailwind-variants'
import { BlockVisibility } from '@components/block-visibility'
import { Veil } from '@components/ui/veil'
import { phoneOrder } from '@modules/block-fields'

// Tipizzazioni strette per Tailwind Variants
type AlignVariant = 'start' | 'center' | 'end' | 'stretch' | undefined
type SpacingVariant = 'none' | 'sm' | 'md' | 'lg'
type JustifyVariant = 'center' | 'right'
const SPACINGS: SpacingVariant[] = ['none', 'sm', 'md', 'lg']

interface SectionComponentProps {
  blok: SectionBlok
  parent?: 'page' | 'carousel'
  singleSection?: boolean
}

export default function Section({
  blok,
  parent,
  singleSection,
}: SectionComponentProps) {
  const Tag = parent !== 'carousel' ? 'section' : 'div'

  // Fallback di protezione per evitare crash a runtime
  const rawContents = blok.contents || []

  const background = rawContents.find(
    (content): content is BackgroundBlok => content.component === 'background'
  )
  const contents = rawContents.filter(
    (content: any) => content.component !== 'background'
  )

  // Type narrowing per prevenire errori sul metodo replaceAll
  const sectionId =
    typeof blok.id === 'string' ? blok.id.replaceAll(' ', '-') : undefined

  // Tema: il campo nuovo, altrimenti la vecchia casella Tema scuro
  const dark = blok.theme ? blok.theme === 'dark' : !!blok.dark
  const spacing = SPACINGS.includes(blok.spacing as SpacingVariant) ? (blok.spacing as SpacingVariant) : 'md'
  // Giustifica: Sinistra o vuoto è la griglia di sempre
  const justify = blok.justify === 'center' || blok.justify === 'right' ? (blok.justify as JustifyVariant) : undefined
  // Riordino relativo sul telefono (vuoto in tutti i blocchi: vale il vecchio Riordino mobile)
  const orders = phoneOrder(contents)

  return (
    <Tag
      id={sectionId}
      className={tagClasses({
        themeDark: dark,
        isSlide: parent === 'carousel',
        hasBackground: !!background,
        singleSection: singleSection,
      })}
      {...storyblokEditable(blok as any)}
    >
      <div
        className={containerClasses({
          spacing,
          justify,
          hasBackground: !!background,
          align: (blok.align?.[0] as AlignVariant) || undefined,
          smAlign: (blok.align?.[1] as AlignVariant) || undefined,
        })}
      >
        {contents.map((content: any) => (
          <BlockVisibility key={content._uid} blok={content} phoneOrder={orders?.get(content._uid)}>
            <StoryblokComponent
              blok={content}
              theme={dark ? 'dark' : 'light'}
              parent={blok.component}
              onBackground={!!background}
            />
          </BlockVisibility>
        ))}
      </div>
      {!!background && (
        <>
          <Veil background={background} dark={dark} />
          <StoryblokComponent blok={background} />
        </>
      )}
    </Tag>
  )
}

const containerClasses = tv({
  base: 'max-w-[1280px] min-h-inherit mx-auto grid grid-cols-12 items-baseline',
  variants: {
    // Spaziatura: spazio interno e spazio tra le colonne (--gap, serve anche a Giustifica). Normale è quella di sempre
    spacing: {
      none: 'p-0 gap-0 [--gap:0px]',
      sm: 'p-4 sm:py-5 md:py-6 [--gap:0.5rem] md:[--gap:1rem] gap-x-[--gap] gap-y-4 md:gap-y-6',
      md: 'p-6 sm:py-8 md:py-10 lg:py-12 [--gap:0.5rem] sm:[--gap:1rem] md:[--gap:1.5rem] gap-x-[--gap] gap-y-6 sm:gap-y-8 md:gap-y-10',
      lg: 'p-6 sm:py-12 md:py-16 lg:py-24 [--gap:1rem] sm:[--gap:1.5rem] md:[--gap:2.5rem] gap-x-[--gap] gap-y-8 sm:gap-y-12 md:gap-y-16',
    },
    // Giustifica: blocchi e testi al centro o a destra (styles/globals.css, section-justify)
    justify: {
      // --ji: i contenitori dentro con Giustifica vuota seguono la sezione
      center: 'section-justify justify-center sm:text-center [--ji:center]',
      right: 'section-justify justify-end sm:text-right [--ji:flex-end]',
    },
    hasBackground: {
      true: 'max-md:pb-24',
    },
    align: {
      start: 'items-start',
      center: 'items-center',
      end: 'items-end',
      stretch: 'items-stretch',
    },
    smAlign: {
      start: 'sm:items-start',
      center: 'sm:items-center',
      end: 'sm:items-end',
      stretch: 'sm:items-stretch',
    },
  },
})

const tagClasses = tv({
  base: 'overflow-hidden',
  variants: {
    themeDark: {
      true: 'dark text-foreground bg-background',
      false: 'light',
    },
    isSlide: {
      true: 'px-8',
    },
    hasBackground: {
      // Uso della tecnica pseudo-element con inset negativo
      true: "relative z-0 py-0 min-h-cover [&_.text-description-blur]:relative [&_.text-description-blur]:z-0 [&_.text-description-blur]:w-fit [&_.text-description-blur]:max-w-full sm:[&_.text-description-blur]:[align-self:var(--ji,flex-start)] [&_.text-description-blur::before]:content-[''] [&_.text-description-blur::before]:absolute [&_.text-description-blur::before]:-inset-4 [&_.text-description-blur::before]:-z-10 [&_.text-description-blur::before]:backdrop-blur-sm [&_.text-description-blur::before]:rounded-3xl",
    },
    singleSection: {
      true: 'min-h-cover',
    },
  },
  compoundVariants: [
    {
      singleSection: true,
      hasBackground: true,
      class: 'sm:min-h-cover',
    },
    {
      singleSection: false,
      hasBackground: true,
      class: 'sm:min-h-3/4',
    },
    {
      hasBackground: true,
      themeDark: true,
      class:
        '[&_h1]:drop-shadow-dark [&_h2]:drop-shadow-dark [&_h3]:drop-shadow-dark [&_h4]:drop-shadow-dark [&_h5]:drop-shadow-dark [&_h6]:drop-shadow-dark [&_p]:drop-shadow-dark',
    },
    {
      hasBackground: true,
      themeDark: false,
      class:
        '[&_h1]:drop-shadow-light [&_h2]:drop-shadow-light [&_h3]:drop-shadow-light [&_h4]:drop-shadow-light [&_h5]:drop-shadow-light [&_h6]:drop-shadow-light [&_p]:drop-shadow-light',
    },
  ],
})