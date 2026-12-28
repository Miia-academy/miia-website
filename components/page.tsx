import type { Page as PageBlok, Location as LocationBlok } from '@types'
import type { ISbStoryData } from '@storyblok/react'
import { StoryblokComponent, storyblokEditable } from '@storyblok/react'
import Meta from '@components/meta'
import StructuredData from '@components/structured-data'
import { BlockVisibility } from '@components/block-visibility'
import Nav from '@components/nav'
import BrochureBar from '@components/brochure-bar'
import { hasBrochureBar } from '@modules/brochure-bar'
import SlotBanner from '@components/banners/slotBanner'
import { BANNER } from '@config/tracking'
import { useRouter } from 'next/router'
import { Fragment, useContext } from 'react'
import { CoverContext } from '@modules/cover-context'
import { visiblePath } from '@modules/cover'

interface PageComponentProps {
  blok: PageBlok
  locations?: Array<ISbStoryData<LocationBlok>>
}

export default function Page({ blok, locations = [] }: PageComponentProps) {
  // Guard clause e calcoli sicuri
  const router = useRouter()
  const { creative } = useContext(CoverContext)
  // Creatività: solo la Copertina, senza il resto della pagina
  const body = (blok.body || []).filter((bodyBlok: any) => !creative || bodyBlok.component === 'cover')
  const path = visiblePath(router.asPath)
  const home = path === '/'
  const singleSection = body.length === 1

  // Type narrowing per risolvere in modo sicuro le relazioni in Strict Mode
  const headerStory = blok.header as ISbStoryData<any> | string | undefined
  const headerContent =
    headerStory && typeof headerStory !== 'string' ? headerStory.content : null

  const footerStory = blok.footer as ISbStoryData<any> | string | undefined
  const footerContent =
    footerStory && typeof footerStory !== 'string' ? footerStory.content : null

  return (
    <div {...storyblokEditable(blok as any)}>
      <Meta {...(blok as any)} noindex={!!blok.auth || creative} />
      {!blok.auth && !creative && <StructuredData title={blok.title} description={blok.description} />}

      {headerContent && !creative && <Nav parent="header" blok={headerContent} />}

      <main className={creative ? undefined : 'min-h-cover'}>
        {body.map((bodyBlok: any) => (
          <Fragment key={bodyBlok._uid}>
            <BlockVisibility blok={bodyBlok}>
              <StoryblokComponent
                blok={bodyBlok}
                parent="page"
                locations={locations}
                singleSection={singleSection}
              />
            </BlockVisibility>
            {/* Fixed banner place in the home, after "Cosa offriamo" */}
            {home && bodyBlok.id === BANNER.homeSlotAfterSection && <SlotBanner slot="home" />}
          </Fragment>
        ))}
      </main>

      {footerContent && !creative && <Nav parent="footer" blok={footerContent} />}

      {!creative && hasBrochureBar(path) && <BrochureBar blocks={body} />}
    </div>
  )
}