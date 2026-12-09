import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// Pixel finali più grandi tra i formati: Link è il più largo, Storia il più alto
const MAX_OUTPUT = { width: 1200, height: 1920 }

/**
 * Anteprima di una creatività nel Visual Editor: i contenuti si disegnano in
 * un iframe grande come il formato, così le misure che dipendono dallo schermo
 * (breakpoint, min-h-screen) sono quelle dello screenshot vero. È un portale
 * React, quindi segue le modifiche dell'editor senza salvare. Tutti i formati
 * sono rimpiccioliti con lo stesso rapporto sui pixel dell'immagine finale,
 * scelto perché il più grande (1200 di larghezza, 1920 di altezza) stia nella pagina.
 */
/** Segnaposto unico nella pagina per i clic girati dall'anteprima (vedi forwardClick). */
function proxyElement(): HTMLElement {
  let proxy = document.getElementById('creative-frame-proxy')
  if (!proxy) {
    proxy = document.createElement('div')
    proxy.id = 'creative-frame-proxy'
    proxy.style.position = 'absolute'
    proxy.style.pointerEvents = 'none'
    document.body.appendChild(proxy)
  }
  return proxy
}

export function CreativeFrame({
  width,
  height,
  density,
  children,
}: {
  width: number
  height: number
  // Densità dello screenshot: i pixel finali sono width × density
  density: number
  children: ReactNode
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [body, setBody] = useState<HTMLElement | null>(null)
  const [scale, setScale] = useState(1)

  // Stili, caratteri e classi della pagina copiati nell'iframe, appena è pronto
  const onLoad = () => {
    const doc = frame.current?.contentDocument
    if (!doc) return
    document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
      doc.head.appendChild(node.cloneNode(true))
    })
    doc.documentElement.className = document.documentElement.className
    doc.documentElement.lang = document.documentElement.lang
    doc.body.className = document.body.className
    doc.body.style.margin = '0'
    doc.addEventListener('click', forwardClick, true)
    setBody(doc.body)
  }

  // Lo script di Storyblok ascolta solo la pagina, non l'iframe: un clic su un
  // blocco dentro l'anteprima va girato a un segnaposto nella pagina, messo
  // sopra il blocco con le stesse informazioni, così l'editor lo apre.
  const forwardClick = (event: MouseEvent) => {
    const target = (event.target as Element | null)?.closest?.('[data-blok-c]')
    const iframe = frame.current
    if (!target || !iframe) return
    event.preventDefault()
    event.stopPropagation()
    const proxy = proxyElement()
    proxy.setAttribute('data-blok-c', target.getAttribute('data-blok-c') || '')
    proxy.setAttribute('data-blok-uid', target.getAttribute('data-blok-uid') || '')
    const outer = iframe.getBoundingClientRect()
    const inner = target.getBoundingClientRect()
    const ratio = outer.width / iframe.offsetWidth
    Object.assign(proxy.style, {
      left: `${outer.left + window.scrollX + inner.left * ratio}px`,
      top: `${outer.top + window.scrollY + inner.top * ratio}px`,
      width: `${inner.width * ratio}px`,
      height: `${inner.height * ratio}px`,
    })
    proxy.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }

  // Stesso rapporto per tutti i formati, sui pixel finali (massimo metà grandezza)
  useEffect(() => {
    const fit = () => {
      const available = (box.current?.parentElement?.clientWidth || 1200) - 32
      const ratio = Math.min(0.5, available / MAX_OUTPUT.width, (window.innerHeight * 0.7) / MAX_OUTPUT.height)
      setScale(ratio * density)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [density])

  return (
    <div className="flex justify-center bg-neutral-800 py-3">
      <div ref={box} style={{ width: width * scale, height: height * scale }} className="overflow-hidden">
        <iframe
          ref={frame}
          title="Anteprima creatività"
          width={width}
          height={height}
          srcDoc="<!DOCTYPE html><html><head></head><body></body></html>"
          onLoad={onLoad}
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            border: 0,
            display: 'block',
          }}
        />
      </div>
      {body && createPortal(children, body)}
    </div>
  )
}
