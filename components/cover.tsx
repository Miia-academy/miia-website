import { useContext, useEffect, useState, type CSSProperties } from 'react'
import { StoryblokComponent, storyblokEditable } from '@storyblok/react'
import { BlockVisibility } from '@components/block-visibility'
import { CREATIVE_FORMATS, adTypeSizes, coverCode, coverCodes, pickCover, type CreativeFormat } from '@modules/cover'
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
  const viewport = useAdSizes(!!creative)
  const versions = inEditor && !code ? blok.versions || [] : []
  const [tab, setTab] = useState<string>('')
  const [format, setFormat] = useState<CreativeFormat['id'] | ''>('')
  const chosen = versions.find((section) => section._uid === tab)
  const shown = chosen ? [chosen] : sections
  const adFormat = versions.length > 0 ? CREATIVE_FORMATS.find((f) => f.id === format) : undefined

  return (
    <>
      {/* Fuori dal blocco modificabile: un clic sulla barra non seleziona la Copertina nell'editor */}
      {versions.length > 0 && (
        <CoverTabs
          versions={versions}
          selected={chosen?._uid ?? ''}
          onSelect={setTab}
          format={format}
          onFormat={setFormat}
        />
      )}
      <div
        {...storyblokEditable(blok as any)}
        className={creative ? 'cover-ad min-h-screen [&>section]:!min-h-screen' : undefined}
        style={creative ? (viewport as CSSProperties) : undefined}
        // The creatives script reads the codes of the versions from here
        data-cover-codes={creative ? coverCodes(blok).join(',') : undefined}
      >
        {adFormat ? (
          <CreativeFrame width={adFormat.width} height={adFormat.height} density={adFormat.scale}>
            <CoverContext.Provider value={{ code, creative: true }}>
              <div
                className="cover-ad min-h-screen [&>section]:!min-h-screen"
                style={adTypeSizes(adFormat.width, adFormat.height) as CSSProperties}
              >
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
    </>
  )
}

/**
 * Barra del Visual Editor, fluttuante in basso (così non la coprono le etichette di Storyblok), compatta: a sinistra la Vista (Pagina o
 * un formato delle creatività ADV) a tendina, poi Predefinita e una scheda per Variante.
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
    ...versions.map((v) => ({ uid: v._uid, label: coverCode(v.id) || 'senza ID' })),
  ]
  return (
    <div
      className="fixed bottom-4 left-1/2 z-[60] flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-1 rounded-full bg-neutral-900/95 px-2 py-1 text-xs text-neutral-200 shadow-large"
      // L'editor di Storyblok non deve vedere i clic sulla barra (selezionerebbe un blocco)
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <select
        aria-label="Vista"
        value={format}
        onChange={(event) => onFormat(event.target.value as CreativeFormat['id'] | '')}
        className="mr-1 rounded bg-neutral-800 px-1.5 py-0.5 text-xs text-neutral-100 outline-none"
      >
        <option value="">Pagina</option>
        {CREATIVE_FORMATS.map((f) => (
          <option key={f.id} value={f.id}>
            ADV {f.label}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap items-center gap-1" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.uid || 'default'}
            type="button"
            role="tab"
            aria-selected={tab.uid === selected}
            onClick={() => onSelect(tab.uid)}
            className={
              tab.uid === selected
                ? 'rounded-full bg-white px-2 py-0.5 font-semibold text-neutral-900'
                : 'rounded-full px-2 py-0.5 hover:bg-neutral-700'
            }
          >
            {tab.label}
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

/** Misure del testo dalla finestra, nelle pagine per le creatività (dopo il caricamento). */
function useAdSizes(creative: boolean) {
  const [sizes, setSizes] = useState<Record<string, string> | undefined>()
  useEffect(() => {
    if (creative) setSizes(adTypeSizes(window.innerWidth, window.innerHeight))
  }, [creative])
  return sizes
}
