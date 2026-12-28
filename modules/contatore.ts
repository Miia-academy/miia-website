/**
 * Contatore anonimo dei passaggi importanti (28/12/2026, richiesta di Miia).
 *
 * GA4 e il pixel vedono solo chi accetta i cookie. Qui si contano, per tutti,
 * l'arrivo da una campagna, la scelta nel banner cookie, l'apertura e l'invio
 * dei moduli. I numeri vanno in Vercel Web Analytics come pagine finte sotto
 * /conta/<passo>/<fonte>/<contenuto>, da leggere con il filtro "requestPath".
 *
 * Niente cookie, niente salvato nel browser, nessun codice personale o di clic:
 * solo il nome della fonte e quello dell'annuncio (utm_content).
 */
import { getAttribution, type Touch } from '@modules/attribution'
import { getConsentPurposes, scelteDalModulo } from '@modules/consent'

export const PREFISSO_CONTATORE = '/conta'

const pulito = (value: string | undefined, vuoto: string) => {
  const text = (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return text || vuoto
}

function fonte(touch?: Touch): string {
  const source = (touch?.source || '').toLowerCase()
  if (!source || source === '(direct)') return 'diretto'
  if (/^(meta|ig|fb)$|instagram|facebook/.test(source)) return 'meta'
  if (/google/.test(source)) return touch?.medium === 'cpc' ? 'google-annunci' : 'google'
  if (/brevo/.test(source)) return 'email'
  return pulito(source, 'altro')
}

/** Indirizzo finto di un passaggio, per esempio /conta/visita/meta/dettagli-1a. */
export function percorsoContatore(passo: string, touch?: Touch): string {
  return [PREFISSO_CONTATORE, pulito(passo, 'altro'), fonte(touch), pulito(touch?.content, 'nessuno')].join('/')
}

export function conta(passo: string) {
  if (typeof window === 'undefined') return
  try {
    const va = (window as unknown as { va?: (event: string, data: unknown) => void }).va
    va?.('pageview', { route: `${PREFISSO_CONTATORE}/[passo]`, path: percorsoContatore(passo, getAttribution().last) })
  } catch {
    // il contatore non deve mai disturbare la pagina
  }
}

/** Scelta salvata da Iubenda, o null se la persona non ha ancora scelto. */
export function sceltaBanner(purposes: Record<string, boolean>): 'accetta' | 'rifiuta' | 'parziale' | null {
  if (Object.keys(purposes).length === 0) return null
  const facoltative = ['2', '3', '4', '5'].filter((p) => p in purposes)
  if (purposes['4'] && purposes['5']) return 'accetta'
  return facoltative.some((p) => purposes[p]) ? 'parziale' : 'rifiuta'
}

/**
 * Una volta per caricamento del sito: conta l'arrivo e aspetta la scelta nel
 * banner. Chi aveva già scelto in una visita passata non viene ricontato.
 * Restituisce la funzione che ferma l'attesa.
 */
export function avviaContatore(): () => void {
  if (typeof window === 'undefined' || /^\/(admin|aziende|studenti\/profilo|creativita)(\/|$)/.test(window.location.pathname)) {
    return () => {}
  }
  // Dopo la pagina vera, che deve portare per prima il sito di provenienza
  const arrivo = window.setTimeout(() => conta('visita'), 500)
  if (sceltaBanner(getConsentPurposes())) return () => window.clearTimeout(arrivo)
  const timer = window.setInterval(() => {
    const scelta = sceltaBanner(getConsentPurposes())
    if (!scelta) return
    window.clearInterval(timer)
    conta(scelteDalModulo() ? 'cookie-dal-modulo' : `cookie-${scelta}`)
  }, 1000)
  return () => {
    window.clearTimeout(arrivo)
    window.clearInterval(timer)
  }
}
