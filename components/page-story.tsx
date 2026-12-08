import { StoryblokComponent, useStoryblokState, type ISbStoryData } from '@storyblok/react'
import type { Page as PageBlok } from '@types'
import { relations } from '@config/relations'
import { OverLink } from '@components/overlink'
import { CoverContext, type CoverChoice } from '@modules/cover-context'

interface PageStoryViewProps {
  story: ISbStoryData<PageBlok> | null
  // Versione della copertina chiesta dall'indirizzo (pages/versione, pages/creativita)
  cover?: CoverChoice
}

/** Una pagina Storyblok con il pulsante WhatsApp, aggiornata dal Visual Editor. */
export default function PageStoryView({ story, cover = {} }: PageStoryViewProps) {
  const page = useStoryblokState(story, {
    resolveRelations: relations.join(','),
    preventClicks: true,
  })

  if (!page?.content) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-neutral-500 text-sm">Contenuto non disponibile.</p>
      </div>
    )
  }

  return (
    <CoverContext.Provider value={cover}>
      <div className="relative min-h-screen overflow-hidden">
        <StoryblokComponent blok={page.content} fullSlug={page.full_slug} />
        {!cover.creative && <OverLink />}
      </div>
    </CoverContext.Provider>
  )
}
