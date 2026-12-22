/**
 * Redirect permanenti da indirizzi del sito precedente che Google ha ancora in indice
 * (controllati in Search Console il 30/11/2026). Li legge next.config.ts.
 *
 * I corsi spostati con i nomi nuovi stanno in config/corsi.ts (redirectCorsi).
 */

const PROGETTI = '/progetti/interior-design'

/** Vecchi nomi dei progetti → nome attuale della pagina. */
const PROGETTI_RINOMINATI: Record<string, string> = {
  'progetto-db-2025': 'progetto-interni-db-marzo-2025',
  'progetto-mrf-2025': 'progetto-interni-mr-giugno-2025',
  'progetto-ar-2025': 'progetto-interni-ar-giugno-2025',
  'progetto-cz-2025': 'progetto-interni-cz-giugno-2025',
  'progetto-jf-2024': 'progetto-interni-jf-giugno-2024',
  'progetto-ap-2026': 'progetto-interni-ap-giugno-2026',
}

export function redirectVecchi() {
  return [
    // Sito precedente: area interni e moda
    { source: '/corsi/interni/corso-interni-primo-livello/:path*', destination: '/corsi/interior-design-arredo', permanent: true },
    { source: '/corsi/interni/corso-interni-secondo-livello/:path*', destination: '/corsi/interior-design-cantiere', permanent: true },
    { source: '/corsi/interni/:path*', destination: '/corsi/interior-design', permanent: true },
    { source: '/corsi/moda/corso-moda-primo-livello/:path*', destination: '/corsi/fashion-design-modellista', permanent: true },
    { source: '/corsi/moda/:path*', destination: '/corsi/fashion-design', permanent: true },
    // Progetti rinominati
    ...Object.entries(PROGETTI_RINOMINATI).map(([vecchio, nuovo]) => ({
      source: `${PROGETTI}/${vecchio}`,
      destination: `${PROGETTI}/${nuovo}`,
      permanent: true,
    })),
    // Storie: spostate il 1/12/2026 da /corsi/interior-design/storie a /storie/interior-design
    { source: '/corsi/interior-design/storie', destination: '/storie', permanent: true },
    { source: '/corsi/interior-design/storie/:slug', destination: '/storie/interior-design/:slug', permanent: true },
    // Le cartelle per area non hanno una pagina propria: l'elenco è /storie
    { source: '/storie/interior-design', destination: '/storie', permanent: true },
    { source: '/storie/fashion-design', destination: '/storie', permanent: true },
    // Stessa cosa per il blog: "Torna indietro" di un articolo aperto da fuori sito porta alla cartella
    { source: '/blog/interior-design', destination: '/blog', permanent: true },
    { source: '/blog/fashion-design', destination: '/blog', permanent: true },
    // Brochure interior: dal 22/12/2026 una versione per scopo. Il nome senza scopo è nelle
    // email già inviate: apre la versione "lavoro", quella predefinita.
    {
      source: '/documenti/presentazione-corso-interior-design-:livello(primo|secondo)-livello.pdf',
      destination: '/documenti/presentazione-corso-interior-design-:livello-livello-lavoro.pdf',
      permanent: false,
    },
    // Offerte di lavoro: ora in /lavoro
    { source: '/offerte-lavoro/:path*', destination: '/lavoro', permanent: true },
  ]
}
