import { StoryblokComponent, storyblokEditable } from '@storyblok/react'
import type { Person as PersonBlok, Action as ActionBlok } from '@types'
import type { StoryblokAsset } from '@commonTypes'
import { Modal, ModalContent, useDisclosure } from '@heroui/react'
import { Image } from '@components/ui/image'
import { PORTRAIT_SIZES, PORTRAIT_WIDTHS, responsiveImage } from '@modules/images'
import { compiler } from 'markdown-to-jsx'
import { Typography } from './typography'
import { tv } from 'tailwind-variants'
import { wrapperWidthClasses } from '@components/ui/wrapper-width'
import { YouTubeEmbed } from '@next/third-parties/google'
import { isStoryResolved } from '@modules/relations'

interface PersonComponentProps {
  blok: PersonBlok
  parent?: string
}

// 1. Escludiamo esplicitamente la stringa vuota dal tipo 'role' generato dalla CLI Storyblok
type PersonRole = Exclude<NonNullable<PersonBlok['role']>, ''>

// 2. Mappa dei ruoli Type-Safe senza la chiave ""
const roles: Record<PersonRole, { icon: string; text: string }> = {
  interior: { icon: 'graduation-cap', text: 'studente' },
  style: { icon: 'design-nib', text: 'estetica' },
  design: { icon: 'ruler-combine', text: 'progettazione' },
  cad: { icon: 'one-point-circle', text: 'modellazione' },
  '3d': { icon: 'sphere', text: 'rendering' },
  building: { icon: 'tools', text: 'cantieristica' },
  lighting: { icon: 'light-bulb-on', text: 'illuminotecnica' },
}

type PersonDataKeys = 'title' | 'description' | 'role' | 'image' | 'video' | 'links'

const dataKeys: PersonDataKeys[] = [
  'title',
  'description',
  'role',
  'image',
  'video',
  'links',
]

interface ResolvedPerson {
  title: string | null
  description: string | null
  role: PersonRole | null
  image: StoryblokAsset | null
  video: string | null
  links: ActionBlok[] | null
}

export function isEmpty(value: unknown): boolean {
  if (!value) return true // null, undefined, '', 0, false
  if (Array.isArray(value)) return value.length === 0 || value.every(isEmpty)
  // Immagine vuota: Storyblok a volte manda solo { fieldtype: 'asset', meta_data: {} },
  // senza filename. Va trattata come vuota, altrimenti copre la foto dell'alias.
  // Anche {} (immagine svuotata via API) è vuota
  if (typeof value === 'object' && Object.keys(value).length === 0) return true
  if (typeof value === 'object' && ('filename' in value || (value as { fieldtype?: string }).fieldtype === 'asset')) {
    return !(value as { filename?: string }).filename
  }
  return false
}

const Person = ({ blok, parent }: PersonComponentProps) => {
  // Type Narrowing dell'alias
  const aliasContent = isStoryResolved<PersonBlok>(blok.alias)
    ? blok.alias.content
    : null

  // Mappatura dei dati sanificando valori vuoti ed eliminando stringhe vuote ""
  const person = dataKeys.reduce<ResolvedPerson>(
    (acc, key) => {
      if (blok.hide?.includes(key as any)) {
        acc[key] = null as any
        return acc
      }

      const ownValue = blok[key]
      const aliasValue = aliasContent?.[key]

      const resolvedValue = !isEmpty(ownValue)
        ? ownValue
        : !isEmpty(aliasValue)
          ? aliasValue
          : null

      // Se la chiave è 'role' e la stringa è vuota, forziamo a null
      if (key === 'role' && resolvedValue === '') {
        acc.role = null
      } else {
        acc[key] = resolvedValue as any
      }

      return acc
    },
    {
      title: null,
      description: null,
      role: null,
      image: null,
      video: null,
      links: null,
    }
  )

  const { isOpen, onOpen, onClose } = useDisclosure()

  const {
    cardClasses,
    headerClasses,
    thumbClasses,
    iconClasses,
    bodyClasses,
    titleClasses,
    roleClasses,
    textClasses,
  } = classes()

  return (
    <article
      id={blok._uid}
      // In un Wrapper (flex) il col-span non vale: stessa larghezza della griglia (1/2, 1/3, 1/4)
      className={cardClasses({ class: parent === 'wrapper' ? CARD_IN_WRAPPER : undefined })}
      {...storyblokEditable(blok as any)}
    >
      {person.image?.filename && (
        <div
          className={headerClasses({ hasPlayer: !!person.video })}
          onClick={onOpen}
        >
          {person.video && (
            <i
              className={iconClasses({
                class: 'iconoir-play-solid',
                hasPlayer: true,
              })}
            />
          )}
          <Image
            classNames={{
              wrapper: thumbClasses(),
            }}
            {...responsiveImage(person.image.filename, PORTRAIT_SIZES, PORTRAIT_WIDTHS)}
            alt={person.image.alt || person.title || ''}
            width={'100%'}
            isZoomed={true}
          />
        </div>
      )}

      <div className={bodyClasses()}>
        {person.title && <h4 className={titleClasses()}>{person.title}</h4>}

        {person.role && roles[person.role] && (
          <h6 className={roleClasses()}>
            <i
              className={iconClasses({
                class: `iconoir-${roles[person.role].icon}`,
              })}
            />
            <span>{roles[person.role].text}</span>
          </h6>
        )}

        {person.description &&
          compiler(person.description, {
            wrapper: ({ children }) => (
              <p className={textClasses()}>{children}</p>
            ),
            forceWrapper: true,
            overrides: Typography({ size: 'small' }),
          })}

        {!!person.links?.length && (
          <div className="flex items-center justify-center">
            {person.links.map((link) => (
              <StoryblokComponent blok={link} key={link._uid} />
            ))}
          </div>
        )}
      </div>

      {!!person.video && isOpen && (
        <Modal
          isOpen={isOpen}
          onClose={onClose}
          className="mx-auto max-h-[80vh] w-auto max-w-none overflow-hidden"
          classNames={{
            wrapper: 'items-center',
            closeButton:
              'fixed top-2 md:top-4 right-2 md:right-4 text-2xl md:text-4xl text-white bg-transparent hover:bg-transparent active:bg-transparent',
          }}
        >
          <ModalContent>
            <YouTubeEmbed
              videoid={person.video}
              params="?rel=0&modestbranding=1&autohide=1&showinfo=0&controls=0"
              width={280}
              height={500}
              style="contain:none;height:inherit;width:inherit;"
            />
          </ModalContent>
        </Modal>
      )}
    </article>
  )
}

const CARD_IN_WRAPPER = wrapperWidthClasses(['1/2', '1/3', '1/4'])

const classes = tv({
  slots: {
    // Card a tutta larghezza della colonna o della slide: la larghezza non dipende dalla lunghezza del nome
    cardClasses: 'col-span-12 sm:col-span-6 md:col-span-4 lg:col-span-3 flex w-full flex-col items-center gap-3',
    // Ritratto di misura fissa (come nella card della griglia), uguale per tutti nel carosello
    headerClasses: 'flex items-center justify-center w-32 shrink-0 aspect-square relative cursor-pointer',
    iconClasses: 'text-foreground transition-all pointer-events-none',
    thumbClasses: 'absolute inset-0 rounded-full overflow-hidden z-10',
    bodyClasses: 'text-center space-y-2',
    titleClasses: 'font-semibold text-xl',
    roleClasses: 'text-sm leading-none inline-flex items-center gap-2',
    textClasses: 'text-small',
  },
  variants: {
    hasPlayer: {
      true: {
        headerClasses:
          '[&_.player]:hover:opacity-100 [&_.player]:hover:translate-y-0 [&_.thumb]:hover:scale-125 ',
        iconClasses:
          'player z-30 translate-y-12 opacity-0 text-3xl text-background',
      },
    },
  },
})

export default Person