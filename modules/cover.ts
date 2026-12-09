/**
 * Copertina a versioni.
 *
 * Il blocco Copertina ha i Contenuti (la versione predefinita) e le Varianti:
 * sezioni il cui campo ID è il codice della versione. Un annuncio porta
 * il codice in `utm_content` (es. `?utm_content=mobili`) e la pagina mostra la
 * sezione con ID "mobili" al posto dei Contenuti.
 *
 * La scelta avviene sul server: il middleware riscrive la richiesta verso
 * `/versione/<codice>/<pagina>`, una pagina statica per codice, così la
 * copertina giusta arriva già nell'HTML (nessun cambio dopo il caricamento).
 * Le creatività per le ADV sono screenshot di `/creativita/<codice>/<pagina>`.
 */

/** Parametro dell'indirizzo che porta il codice della versione. */
export const COVER_PARAM = 'utm_content'

/** Codice della versione predefinita (i Contenuti della Copertina). */
export const DEFAULT_COVER = 'predefinita'

/** Prefissi delle pagine interne che mostrano una versione (vedi pages/versione e pages/creativita). */
export const VERSION_PREFIX = '/versione'
export const CREATIVE_PREFIX = '/creativita'

const MAX_CODE_LENGTH = 40

/**
 * Pagine scritte nel codice (cartella pages/), non in Storyblok: non hanno
 * copertina e non vanno mai riscritte verso una versione.
 * tests/cover.test.ts controlla che ci siano tutte.
 */
export const CODE_ROUTES = [
  '/admin',
  '/aziende/candidati',
  '/aziende/login',
  '/aziende/profilo',
  '/conferma',
  '/iscrizione',
  '/lavoro/inserzioni',
  '/open-day/accedi',
  '/risposta',
  '/sitemap.xml',
  '/studenti/login',
  '/studenti/profilo',
  VERSION_PREFIX,
  CREATIVE_PREFIX,
]

/** True when the address is a Storyblok page, the only ones with a cover. */
export function isStoryblokPath(pathname: string): boolean {
  return !CODE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))
}

/**
 * Codice confrontabile: minuscole, spazi e simboli diventano trattini.
 * Vale sia per `utm_content` sia per l'ID della sezione, quindi
 * "Mobili ottobre" e "mobili-ottobre" sono lo stesso codice.
 */
export function coverCode(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_CODE_LENGTH)
}

interface CoverSection {
  id?: unknown
}

/**
 * Campo "Mostra in" di ogni blocco: vuoto (sempre), "page" solo nella pagina,
 * "ad" solo nelle creatività per le ADV.
 */
export function isShownIn(showIn: unknown, creative: boolean): boolean {
  if (showIn === 'page') return !creative
  if (showIn === 'ad') return creative
  return true
}

/** Codici delle Varianti, nell'ordine dell'editor, senza vuoti né doppioni. */
export function coverCodes(blok: { versions?: CoverSection[] }): string[] {
  const codes = (blok.versions || []).map((section) => coverCode(section.id)).filter(Boolean)
  return Array.from(new Set(codes))
}

/**
 * Sezioni da mostrare: la versione con quel codice se esiste, altrimenti i
 * Contenuti. Un codice sconosciuto (o nessun codice) mostra la predefinita.
 */
export function pickCover<T extends CoverSection>(
  blok: { contents?: T[]; versions?: T[] },
  code?: string | null
): { code: string; sections: T[] } {
  const wanted = coverCode(code)
  const version = wanted ? (blok.versions || []).find((section) => coverCode(section.id) === wanted) : undefined
  if (version) return { code: wanted, sections: [version] }
  return { code: DEFAULT_COVER, sections: blok.contents || [] }
}

/**
 * Percorso della pagina vista da chi visita, senza il prefisso interno della
 * versione: `/versione/mobili/corsi/x` → `/corsi/x`, `/versione/mobili` → `/`.
 * Serve a indirizzo canonico, banner e tracciamenti, che non devono vedere il prefisso.
 */
export function visiblePath(asPath: string): string {
  const path = asPath.split(/[?#]/)[0] || '/'
  for (const prefix of [VERSION_PREFIX, CREATIVE_PREFIX]) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      const rest = path.slice(prefix.length).replace(/^\/[^/]*/, '')
      return rest || '/'
    }
  }
  return path
}

/**
 * Indirizzo interno della versione per una pagina pubblica, usato dal
 * middleware: `/corsi/x` + "mobili" → `/versione/mobili/corsi/x`.
 */
export function versionPath(pathname: string, code: string): string {
  const path = pathname === '/' ? '' : pathname.replace(/\/+$/, '')
  return `${VERSION_PREFIX}/${code}${path}`
}

/**
 * Formati delle creatività per le ADV, in pixel CSS: lo screenshot li moltiplica
 * per `scale`, così il testo si impagina come su un telefono e l'immagine esce nitida.
 * Gli stessi di scripts/creativita.mjs; nel Visual Editor l'interruttore ADV
 * mostra la copertina in questi riquadri.
 */
export const CREATIVE_FORMATS = [
  { id: 'link', label: 'Link 1200×630', width: 1200, height: 630, scale: 1 },
  { id: 'quadrato', label: 'Quadrato 1080×1080', width: 540, height: 540, scale: 2 },
  { id: 'verticale', label: 'Verticale 1080×1350', width: 540, height: 675, scale: 2 },
  { id: 'storia', label: 'Storia 1080×1920', width: 540, height: 960, scale: 2 },
] as const

export type CreativeFormat = (typeof CREATIVE_FORMATS)[number]

/**
 * Misure del testo nelle creatività ADV: seguono l'area del formato (larghezza
 * e altezza insieme), non solo la larghezza come nella pagina. Il titolo non
 * supera circa il 55% dell'altezza su 5 righe; descrizione in proporzione.
 */
export function adTypeSizes(width: number, height: number): Record<string, string> {
  const title = Math.round(Math.min(0.096 * Math.sqrt(width * height), 0.115 * height))
  const body = Math.max(16, Math.round(title * 0.36))
  return { '--ad-title': `${title}px`, '--ad-body': `${body}px` }
}
