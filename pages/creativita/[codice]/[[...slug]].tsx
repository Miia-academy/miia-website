import type { GetStaticPaths, GetStaticPropsContext } from 'next'
import { coverCode } from '@modules/cover'
import { loadPageStory, type PageStoryProps } from '@modules/page-story'
import PageStoryView from '@components/page-story'

/**
 * Solo la copertina di una pagina, a tutto schermo, per fare le creatività
 * delle ADV con uno screenshot (scripts/creativita.mjs). Il codice
 * "predefinita" mostra i Contenuti, gli altri la Versione con quell'Ancora.
 * Niente menu, banner, WhatsApp né Tag Manager; non va nei motori di ricerca.
 */
interface CreativePageProps extends PageStoryProps {
  code: string
}

export default function CreativePage({ story, code }: CreativePageProps) {
  return (
    <PageStoryView story={story} cover={{ code, creative: true }} />
  )
}

export const getStaticProps = async ({ params, draftMode }: GetStaticPropsContext) => {
  const slug = Array.isArray(params?.slug) ? params.slug.join('/') : ''
  const result = await loadPageStory(slug || 'home', draftMode)
  if (!('props' in result)) return result
  return { ...result, props: { ...result.props, code: coverCode(params?.codice), bare: true } }
}

export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' })
