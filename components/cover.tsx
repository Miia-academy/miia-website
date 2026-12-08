import { useContext, useEffect, useState } from 'react'
import { StoryblokComponent, storyblokEditable } from '@storyblok/react'
import { BlockVisibility } from '@components/block-visibility'
import { COVER_PARAM, coverCode, coverCodes, pickCover } from '@modules/cover'
import { CoverContext } from '@modules/cover-context'

interface CoverSection {
  _uid: string
  component: string
  id?: string
  hide_on?: string[]
  hide_mobile?: boolean
}

interface CoverComponentProps {
  blok: {
    _uid: string
    contents?: CoverSection[]
    versions?: CoverSection[]
  }
}

/**
 * Copertina della pagina: i Contenuti, o la Versione il cui campo ID
 * corrisponde al codice dell'indirizzo (vedi modules/cover.ts).
 * Nel Visual Editor sotto la predefinita compaiono anche tutte le Varianti,
 * ognuna con il suo codice, per lavorarci senza cambiare indirizzo.
 */
export default function Cover({ blok }: CoverComponentProps) {
  const { code, creative } = useContext(CoverContext)
  const { sections } = pickCover(blok, code)
  const inEditor = useInEditor()
  const versions = inEditor && !code ? blok.versions || [] : []

  return (
    <div
      {...storyblokEditable(blok as any)}
      className={creative ? 'min-h-screen [&>section]:!min-h-screen' : undefined}
      // The creatives script reads the codes of the versions from here
      data-cover-codes={creative ? coverCodes(blok).join(',') : undefined}
    >
      {sections.map((section) => (
        <CoverSectionView key={section._uid} section={section} />
      ))}
      {versions.map((section) => (
        <div key={section._uid}>
          <p className="bg-neutral-900 px-6 py-2 text-sm text-neutral-200">
            Variante <b>{coverCode(section.id) || 'senza ID'}</b>
            {coverCode(section.id) && <> · si vede con ?{COVER_PARAM}={coverCode(section.id)}</>}
          </p>
          <CoverSectionView section={section} />
        </div>
      ))}
    </div>
  )
}

function CoverSectionView({ section }: { section: CoverSection }) {
  return (
    <BlockVisibility blok={section}>
      <StoryblokComponent blok={section} parent="page" />
    </BlockVisibility>
  )
}

/** True inside the Storyblok Visual Editor (after mount, so the published HTML never changes). */
function useInEditor() {
  const [inEditor, setInEditor] = useState(false)
  useEffect(() => {
    setInEditor(window.self !== window.top && window.location.search.includes('_storyblok'))
  }, [])
  return inEditor
}
