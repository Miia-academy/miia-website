import type { Background as BackgroundBlok, Person as PersonBlok } from '@types'
import { storyblokEditable } from '@storyblok/react'
import { tv } from 'tailwind-variants'
import { Fragment, useState, type CSSProperties } from 'react'
import { isStoryResolved } from '@modules/relations'
import { portraitCrop, responsiveImage, IMAGE_WIDTHS } from '@modules/images'
import { assetFocus, focusString, objectPosition, parseFocus } from '@modules/block-fields'

interface BackgroundComponentProps {
  blok: BackgroundBlok
}

type PositionVariant = 'right' | 'center' | 'left' | undefined

// Phones and the portrait creatives use a portrait cut of the image, around the point to keep in view
const PHONE_MEDIA = '(max-width: 767px)'

export default function Background({ blok }: BackgroundComponentProps) {
  if (!blok.image?.filename && !blok.video) return null
  const Backgrounds = backgrounds[blok.image?.filename ? 'image' : 'video']
  return <Backgrounds blok={blok} />
}

const BackgroundImage = ({ blok }: BackgroundComponentProps) => {
  const image = blok.image!
  const desktop = responsiveImage(image.filename, '100vw', [...IMAGE_WIDTHS, 2560])

  // Posizione: il punto da tenere in vista per dispositivo (campo nuovo), altrimenti
  // la vecchia Posizione, altrimenti il punto focale scelto negli asset
  const points = parseFocus(blok.focus)
  const legacy = blok.position?.some(Boolean)
  const assetPoint = assetFocus(image.filename, image.focus)
  const phoneFocus = points ? focusString(image.filename, points.phone) : image.focus
  const phone = portraitCrop(image.filename, phoneFocus)
  const focusStyle = points
    ? ({
        '--focus-phone': objectPosition(points.phone),
        '--focus-tablet': objectPosition(points.tablet),
        '--focus-desktop': objectPosition(points.desktop),
      } as CSSProperties)
    : !legacy && assetPoint
      ? ({ objectPosition: objectPosition(assetPoint) } as CSSProperties)
      : undefined

  // Risoluzione Type-Safe della relazione 'author' (Person)
  const authorStory = isStoryResolved<PersonBlok>(blok.author) ? blok.author : null
  const authorTitle = authorStory?.content?.title

  // Sanificazione dell'array position di Storyblok: converte "" o falsy in undefined
  const rawPosition = blok.position?.[0]
  const rawSmPosition = blok.position?.[1]

  const positionAttr = (points || rawPosition === '' ? undefined : rawPosition) as PositionVariant
  const smPositionAttr = (points || rawSmPosition === '' ? undefined : rawSmPosition) as PositionVariant

  return (
    <Fragment>
      {authorTitle && (
        <p className="absolute bottom-4 right-4 z-30 rounded-full bg-background bg-opacity-75 px-2 py-1 text-xs">
          @{authorTitle}
        </p>
      )}
      <div className="absolute -z-20 inset-0" {...storyblokEditable(blok as any)}>
        {/* One download only: the browser picks the phone or the desktop image */}
        <picture>
          {phone && <source media={PHONE_MEDIA} srcSet={phone} sizes="100vw" />}
          <img
            className={backgroundClasses({
              position: positionAttr,
              smPosition: smPositionAttr,
              focus: !!points,
            })}
            style={focusStyle}
            src={desktop.src}
            srcSet={desktop.srcSet}
            sizes={desktop.sizes}
            alt={image.alt || ''}
            fetchPriority="high"
          />
        </picture>
      </div>
    </Fragment>
  )
}

const youtubeUrl = (id: string) =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&autohide=1&showinfo=0&mute=1&controls=0&autoplay=1&loop=1&playlist=${id}`

const BackgroundVideo = ({ blok }: BackgroundComponentProps) => {
  // Autoplay: vuoto vale sì, come sempre. Con no si vede l'anteprima e il video parte al clic
  const [playing, setPlaying] = useState(blok.autoplay !== false)
  const id = blok.video!

  if (!playing) {
    return (
      <Fragment>
        <img
          {...storyblokEditable(blok as any)}
          className="absolute inset-0 -z-20 h-full w-full object-cover"
          src={`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`}
          alt=""
        />
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="absolute bottom-4 left-4 z-30 inline-flex items-center gap-2 rounded-full bg-background/80 px-4 py-2 type-body font-semibold"
        >
          <i className="iconoir-play-solid" aria-hidden="true" />
          Guarda il video
        </button>
      </Fragment>
    )
  }

  return (
    <iframe
      {...storyblokEditable(blok as any)}
      className="absolute left-1/2 top-1/2 -z-20 h-full min-h-[56.25vw] w-[177.77777778vh] min-w-full -translate-x-1/2 -translate-y-1/2"
      src={youtubeUrl(id)}
      allow="autoplay"
      referrerPolicy="strict-origin-when-cross-origin"
      aria-hidden="true"
    />
  )
}

const backgrounds = {
  image: BackgroundImage,
  video: BackgroundVideo,
}

const backgroundClasses = tv({
  base: 'absolute inset-0 h-full w-full object-cover object-center',
  variants: {
    position: {
      right: 'object-right',
      center: 'object-center',
      left: 'object-left',
    },
    smPosition: {
      right: 'sm:object-right',
      center: 'sm:object-center',
      left: 'sm:object-left',
    },
    // Posizione in percentuale per telefono, tablet e computer
    focus: {
      true: 'object-[var(--focus-phone)] md:object-[var(--focus-tablet)] lg:object-[var(--focus-desktop)]',
    },
  },
})