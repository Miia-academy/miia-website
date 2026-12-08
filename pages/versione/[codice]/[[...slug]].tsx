import type { GetStaticPaths, GetStaticPropsContext } from 'next'
import { coverCode } from '@modules/cover'
import { loadPageStory, type PageStoryProps } from '@modules/page-story'
import PageStoryView from '@components/page-story'

/**
 * Pagina con la versione della copertina scelta da `utm_content`.
 * Ci arriva solo il middleware (riscrittura): chi visita vede l'indirizzo
 * normale della pagina e l'indirizzo canonico resta quello senza versione.
 */
interface VersionPageProps extends PageStoryProps {
  code: string
}

export default function VersionPage({ story, code }: VersionPageProps) {
  return <PageStoryView story={story} cover={{ code }} />
}

export const getStaticProps = async ({ params, draftMode }: GetStaticPropsContext) => {
  const slug = Array.isArray(params?.slug) ? params.slug.join('/') : ''
  const result = await loadPageStory(slug || 'home', draftMode)
  if (!('props' in result)) return result
  return { ...result, props: { ...result.props, code: coverCode(params?.codice) } }
}

// Generate each version on its first visit, then keep it like the other pages
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' })
