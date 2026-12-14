import { describe, expect, it } from 'vitest'
import { pulisciEventoAnalytics } from '@modules/web-analytics'

const pagina = (url: string) => pulisciEventoAnalytics({ type: 'pageview', url })

describe('pulisciEventoAnalytics', () => {
  it('lascia le pagine pubbliche e i parametri utm', () => {
    expect(pagina('https://www.miia.it/corsi/interior-design?utm_source=meta&utm_content=a1')?.url).toBe(
      'https://www.miia.it/corsi/interior-design?utm_source=meta&utm_content=a1',
    )
  })

  it("toglie l'email e gli altri parametri dall'indirizzo", () => {
    expect(pagina('https://www.miia.it/iscrizione/arredo?email=a%40b.it&edizione=x&fbclid=123#form')?.url).toBe(
      'https://www.miia.it/iscrizione/arredo',
    )
  })

  it("nasconde il codice personale di accesso all'open day", () => {
    expect(pagina('https://www.miia.it/open-day/accedi/ABC123?email=a%40b.it')?.url).toBe(
      'https://www.miia.it/open-day/accedi/[codice]',
    )
    expect(pagina('https://www.miia.it/open-day/accedi?email=a%40b.it')?.url).toBe(
      'https://www.miia.it/open-day/accedi',
    )
  })

  it('non manda le aree riservate', () => {
    for (const path of ['/admin', '/admin/iscrizioni', '/aziende/profilo', '/studenti/profilo', '/creativita/x']) {
      expect(pagina(`https://www.miia.it${path}`)).toBeNull()
    }
    expect(pagina('https://www.miia.it/studenti')).not.toBeNull()
    expect(pagina('https://www.miia.it/administration')).not.toBeNull()
  })
})
