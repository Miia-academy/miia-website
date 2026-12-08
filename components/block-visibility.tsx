import { useContext, type CSSProperties, type ReactNode } from 'react'
import { CoverContext } from '@modules/cover-context'
import { isShownIn } from '@modules/cover'
import { devices, hideOnClasses } from '@modules/block-fields'

interface VisibilityFields {
  hide_on?: unknown
  hide_mobile?: unknown
  show_in?: unknown
}

/**
 * Visibilità di ogni blocco, dai suoi campi comuni.
 *
 * - "Mostra in": sempre, solo nella pagina o solo nelle creatività per le ADV
 *   (pages/creativita). Così nella stessa sezione stanno il titolo dell'annuncio
 *   e quello della pagina, con la stessa foto.
 * - "Nascondi su": il blocco non si vede sui dispositivi scelti (telefono,
 *   tablet, computer). Se è vuoto vale ancora il vecchio "Nascondi da mobile",
 *   sotto i 480px.
 * - "Riordino": la posizione sul telefono, calcolata dal gruppo (phoneOrder).
 * Il contenitore usa display: contents, quindi dove il blocco si vede resta un
 * elemento diretto della griglia o del Contenitore (colonne invariate).
 */
export function BlockVisibility({
  blok,
  phoneOrder,
  children,
}: {
  blok: VisibilityFields
  // Posizione sul telefono dal Riordino relativo del gruppo (modules/block-fields phoneOrder)
  phoneOrder?: number
  children: ReactNode
}) {
  const { creative } = useContext(CoverContext)
  if (!isShownIn(blok?.show_in, !!creative)) return null
  const hideOn = devices(blok?.hide_on).length ? hideOnClasses(blok?.hide_on) : blok?.hide_mobile ? 'max-sm:hidden' : ''
  if (!hideOn && phoneOrder === undefined) return <>{children}</>
  if (phoneOrder === undefined) return <div className={`contents ${hideOn}`}>{children}</div>
  // Sul telefono l'ordine va al blocco dentro, che è l'elemento vero della griglia;
  // important perché vinca sul vecchio Riordino mobile del blocco
  return (
    <div
      className={`contents max-md:[&>*]:!order-[var(--phone-order)] ${hideOn}`}
      style={{ '--phone-order': phoneOrder } as CSSProperties}
    >
      {children}
    </div>
  )
}
