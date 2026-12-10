import type { GetStaticPropsContext } from 'next'
import { getStoryblokApi, type ISbStoryData } from '@storyblok/react'
import { getStoryblokVersion } from '@config/version'
import { PAGE_COMPONENTS } from '@modules/page-types'
import { loadPageStory, type PageStoryProps } from '@modules/page-story'
import PageStoryView from '@components/page-story'

const EXCLUDING_SLUGS = ['home', 'splash']

export default function PageStory({ story }: PageStoryProps) {
  return <PageStoryView story={story} />
}

export const getStaticProps = async ({ params, draftMode }: GetStaticPropsContext) => {
  const slugArray = params?.slug ? (Array.isArray(params.slug) ? params.slug : [params.slug]) : []
  return loadPageStory(slugArray.join('/') || 'home', draftMode)
}

export const getStaticPaths = async () => {
  const storyblokApi = getStoryblokApi()
  const version = getStoryblokVersion()

  try {
    const { data } = await storyblokApi.getStories({
      version,
      per_page: 100,
      filter_query: {
        component: {
          in: PAGE_COMPONENTS.join(','),
        },
      },
    })

    const paths = data.stories
      .filter((story: ISbStoryData) => !EXCLUDING_SLUGS.includes(story.full_slug))
      .map((story: ISbStoryData) => {
        const slug = story.full_slug.split('/')
        return { params: { slug } }
      })

    return {
      paths,
      fallback: 'blocking',
    }
  } catch (error) {
    console.error('[getStaticPaths Error] Errore durante il fetching degli static paths:', error)
    return {
      paths: [],
      fallback: 'blocking',
    }
  }
}