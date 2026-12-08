import { createContext } from 'react'

/** Versione della copertina chiesta dall'indirizzo; `creative` nelle pagine per le creatività. */
export interface CoverChoice {
  code?: string
  creative?: boolean
}

export const CoverContext = createContext<CoverChoice>({})
