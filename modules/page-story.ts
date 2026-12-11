import { getStoryblokApi, type ISbStoryData } from '@storyblok/react'
import type { GetStaticPropsResult } from 'next'
import type { Page as PageBlok } from '@types'
import { getCachedData, type GlobalData } from '@modules/cache'
import { relations } from '@config/relations'
import { optimizePayload } from '@modules/sanitize'
import { getStoryblokVersion } from '@config/version'
import { canShowStory, personRedirect } from '@modules/page-types'

export interface PageStoryProps {
  story: ISbStoryData<PageBlok> | null
  data: GlobalData
  draft: boolean
}

/** Pagine statiche ricostruite al massimo ogni ora (ogni secondo in bozza). */
const REVALIDATE = 3600

/**
 * Props di una pagina Storyblok dal suo slug, per getStaticProps.
 * Usata dalla rotta di tutte le pagine e dalle rotte delle versioni della copertina.
 */
export async function loadPageStory(
  slug: string,
  draftMode?: boolean
): Promise<GetStaticPropsResult<PageStoryProps>> {
  const version = getStoryblokVersion()
  const isDraft = version === 'draft' || !!draftMode

  if (slug.startsWith('_next') || slug.includes('.json') || slug.startsWith('.well-known')) {
    return { notFound: true }
  }

  let story: ISbStoryData | null = null
  try {
    // cv = adesso: il client Storyblok ricorda la versione della cache (cv) della prima
    // risposta e la riusa finché la funzione resta attiva, così un aggiornamento su
    // richiesta (pubblicazione, generatore delle creatività) rifarebbe la pagina vecchia.
    const response = await getStoryblokApi().getStory(slug, {
      version,
      resolve_relations: relations.join(','),
      ...(isDraft ? {} : { cv: Date.now() }),
    })
    story = response.data ? response.data.story : null
  } catch (error) {
    console.error(`[PageStory Error] Impossibile recuperare lo slug: ${slug}`, error)
    return { notFound: true }
  }

  // Data stories (people, courses, events, locations, forms...) are not pages: 404 on the published site
  if (!story || !canShowStory(story.content?.component, isDraft)) {
    // Students and teachers: to the list page, the other data stories: 404
    const destination = story?.content?.component === 'person' ? personRedirect(story.full_slug) : null
    if (destination) {
      return { redirect: { destination, permanent: true }, revalidate: REVALIDATE }
    }
    return { notFound: true, revalidate: REVALIDATE }
  }

  const globalData = await getCachedData(version)

  return {
    props: {
      story: isDraft ? JSON.parse(JSON.stringify(story)) : optimizePayload(story),
      data: optimizePayload(globalData),
      draft: isDraft,
    },
    revalidate: isDraft ? 1 : REVALIDATE,
  }
}
