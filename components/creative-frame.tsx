import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Anteprima di una creatività nel Visual Editor: i contenuti si disegnano in
 * un iframe grande come il formato, così le misure che dipendono dallo schermo
 * (breakpoint, min-h-screen) sono quelle dello screenshot vero. È un portale
 * React, quindi segue le modifiche dell'editor senza salvare. Il riquadro è
 * rimpicciolito per stare nella pagina.
 */
export function CreativeFrame({ width, height, children }: { width: number; height: number; children: ReactNode }) {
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
    setBody(doc.body)
  }

  // Il riquadro sta nella larghezza disponibile e in tre quarti dell'altezza della finestra
  useEffect(() => {
    const fit = () => {
      const available = box.current?.parentElement?.clientWidth || width
      setScale(Math.min(1, (available - 32) / width, (window.innerHeight * 0.75) / height))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [width, height])

  return (
    <div className="flex justify-center bg-neutral-800 py-4">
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
