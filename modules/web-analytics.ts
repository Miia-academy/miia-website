import type { BeforeSendEvent } from '@vercel/analytics/next'

/**
 * Vercel Web Analytics: cosa parte verso Vercel per ogni pagina vista.
 *
 * Non usa cookie e non salva niente nel browser, quindi non passa dal
 * banner Iubenda. Per non mandare dati personali:
 * - aree riservate (admin, aziende, profilo studenti) escluse;
 * - dell'indirizzo restano solo i parametri utm_*, il resto (email,
 *   codici, fbclid, ...) viene tolto;
 * - il codice personale di accesso all'open day nel percorso diventa
 *   un segnaposto.
 */

const AREE_ESCLUSE = ['/admin', '/aziende', '/studenti/profilo', '/api', '/creativita']

const CODICE_ACCESSO_OPENDAY = /^\/open-day\/accedi\/[^/]+/

const escluso = (path: string) =>
  AREE_ESCLUSE.some((area) => path === area || path.startsWith(`${area}/`))

export function pulisciEventoAnalytics(event: BeforeSendEvent): BeforeSendEvent | null {
  let url: URL
  try {
    url = new URL(event.url)
  } catch {
    return null
  }
  if (escluso(url.pathname)) return null

  url.pathname = url.pathname.replace(CODICE_ACCESSO_OPENDAY, '/open-day/accedi/[codice]')
  for (const key of [...url.searchParams.keys()]) {
    if (!key.toLowerCase().startsWith('utm_')) url.searchParams.delete(key)
  }
  url.hash = ''

  return { ...event, url: url.toString() }
}
