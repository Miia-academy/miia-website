import { useContext, useEffect, useState } from 'react'
import { StoryblokComponent, storyblokEditable } from '@storyblok/react'
import { BlockVisibility } from '@components/block-visibility'
import { COVER_PARAM, CREATIVE_FORMATS, coverCode, coverCodes, pickCover, type CreativeFormat } from '@modules/cover'
import { CreativeFrame } from '@components/creative-frame'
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
 * Copertina della pagina: i Contenuti, o la Variante il cui campo ID
 * corrisponde al codice dell'indirizzo (vedi modules/cover.ts).
 * Nel Visual Editor sopra la copertina compaiono delle schede, Predefinita e
 * un ID per Variante, per vederne una alla volta senza cambiare indirizzo,
 * e l'interruttore Pagina / ADV: con ADV la copertina si vede come la
 * creatività, nel formato scelto, con i blocchi "Mostra in" ADV.
 */
export default function Cover({ blok }: CoverComponentProps) {
  const { code, creative } = useContext(CoverContext)
  const { sections } = pickCover(blok, code)
  const inEditor = useInEditor()
  const versions = inEditor && !code ? blok.versions || [] : []
  const [tab, setTab] = useState<string>('')
  const [format, setFormat] = useState<CreativeFormat['id'] | ''>('')
  const chosen = versions.find((section) => section._uid === tab)
  const shown = chosen ? [chosen] : sections
  const adFormat = versions.length > 0 ? CREATIVE_FORMATS.find((f) => f.id === format) : undefined

  return (
    <div
      {...storyblokEditable(blok as any)}
      className={creative ? 'min-h-screen [&>section]:!min-h-screen' : undefined}
      // The creatives script reads the codes of the versions from here
      data-cover-codes={creative ? coverCodes(blok).join(',') : undefined}
    >
      {versions.length > 0 && (
        <CoverTabs
          versions={versions}
          selected={chosen?._uid ?? ''}
          onSelect={setTab}
          format={format}
          onFormat={setFormat}
        />
      )}
      {adFormat ? (
        <CreativeFrame width={adFormat.width} height={adFormat.height}>
          <CoverContext.Provider value={{ code, creative: true }}>
            <div className="min-h-screen [&>section]:!min-h-screen">
              {shown.map((section) => (
                <CoverSectionView key={section._uid} section={section} />
              ))}
            </div>
          </CoverContext.Provider>
        </CreativeFrame>
      ) : (
        shown.map((section) => <CoverSectionView key={section._uid} section={section} />)
      )}
    </div>
  )
}

/**
 * Schede del Visual Editor: Predefinita e una per Variante, con l'indirizzo
 * che la mostra; sotto, Pagina o uno dei formati delle creatività ADV.
 */
function CoverTabs({
  versions,
  selected,
  onSelect,
  format,
  onFormat,
}: {
  versions: CoverSection[]
  selected: string
  onSelect: (uid: string) => void
  format: string
  onFormat: (format: CreativeFormat['id'] | '') => void
}) {
  const tabs = [
    { uid: '', label: 'Predefinita' },
    ...versions.map((v) => ({
      uid: v._uid,
      label: coverCode(v.id) || 'senza ID',
    })),
  ]
  const current = versions.find((v) => v._uid === selected)
  const currentCode = current ? coverCode(current.id) : ''
  const views = [
    { id: '' as const, label: 'Pagina' },
    ...CREATIVE_FORMATS.map((f) => ({ id: f.id, label: `ADV ${f.label}` })),
  ]
  return (
    <div className="bg-neutral-900 text-sm text-neutral-200">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2" role="tablist">
        <span className="mr-2 text-neutral-400">Copertina</span>
        {tabs.map((tab) => (
          <button
            key={tab.uid || 'default'}
            type="button"
            role="tab"
            aria-selected={tab.uid === selected}
            onClick={() => onSelect(tab.uid)}
            className={
              tab.uid === selected
                ? 'rounded-full bg-white px-3 py-1 font-semibold text-neutral-900'
                : 'rounded-full px-3 py-1 hover:bg-neutral-700'
            }
          >
            {tab.label}
          </button>
        ))}
        {currentCode && (
          <span className="ml-auto text-neutral-400">
            sul sito con ?{COVER_PARAM}={currentCode}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-neutral-700 px-4 py-2" role="tablist">
        <span className="mr-2 text-neutral-400">Vista</span>
        {views.map((view) => (
          <button
            key={view.id || 'page'}
            type="button"
            role="tab"
            aria-selected={view.id === format}
            onClick={() => onFormat(view.id)}
            className={
              view.id === format
                ? 'rounded-full bg-white px-3 py-1 font-semibold text-neutral-900'
                : 'rounded-full px-3 py-1 hover:bg-neutral-700'
            }
          >
            {view.label}
          </button>
        ))}
      </div>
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
