import Head from 'next/head'
import { useRouter } from 'next/router'
import { canonicalUrl, plainText } from '@components/meta'
import { useDataContext } from '@modules/context'
import { visiblePath } from '@modules/cover'
import { course, courseName, coursePage, organization } from '@modules/structured-data'

interface StructuredDataProps {
  /** Titolo e riassunto dei metadati della pagina. */
  title?: string
  description?: string
}

/** Schede schema.org della pagina (vedi modules/structured-data). Non si vedono nella pagina. */
export default function StructuredData({ title, description }: StructuredDataProps) {
  const router = useRouter()
  const { courses, locations } = useDataContext()
  const path = visiblePath(router?.asPath || '/').split(/[?#]/)[0]

  const page = coursePage(path)
  const today = new Date().toISOString().slice(0, 10)
  const meta = {
    // Il nome del corso, senza il marchio in fondo al titolo ("… | MIIA"): plainText toglie già la "|"
    title: courseName(title),
    description: plainText(description),
    url: canonicalUrl(path),
  }
  const items = [organization(locations), page && course(page, meta, courses, locations, today)].filter(Boolean)

  return (
    <Head>
      {items.map((item, index) => (
        <script
          key={`ld-${index}`}
          type="application/ld+json"
          // JSON con "<" protetto, perché finisce dentro un tag script
          dangerouslySetInnerHTML={{ __html: JSON.stringify(item).replace(/</g, '\\u003c') }}
        />
      ))}
    </Head>
  )
}
