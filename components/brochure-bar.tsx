import { useEffect, useMemo, useRef, useState } from 'react'
import { StoryblokComponent } from '@storyblok/react'
import { brochureForms, FORM_ATTRIBUTE, nearestForm, type FormPosition } from '@modules/brochure-bar'

interface BrochureBarProps {
  blocks: unknown
  // Riga sopra il pulsante, dalle impostazioni della pagina
  text?: string
}

/**
 * Barra fissa in basso, solo sul telefono, con il modulo brochure più vicino a
 * quello che si legge. Si nasconde quando un pulsante brochure della pagina è già
 * sullo schermo. Lo spazio vuoto lascia leggere la fine della pagina sopra la barra.
 */
export default function BrochureBar({ blocks, text }: BrochureBarProps) {
  const forms = useMemo(() => brochureForms(blocks), [blocks])
  const bar = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState<{ uid: string | null; visible: boolean }>({ uid: null, visible: false })

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const positions: FormPosition[] = []
      for (const { _uid } of forms) {
        const button = document.querySelector(`main [${FORM_ATTRIBUTE}="${_uid}"]`)
        const rect = button?.getBoundingClientRect()
        if (rect?.height) positions.push({ uid: _uid, top: rect.top, bottom: rect.bottom })
      }
      const next = nearestForm(positions, window.innerHeight - (bar.current?.offsetHeight ?? 0))
      setCurrent((previous) => (previous.uid === next.uid && previous.visible === next.visible ? previous : next))
    }
    const schedule = () => {
      frame ||= requestAnimationFrame(update)
    }
    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [forms])

  if (!forms.length) return null
  const shown = forms.some(({ _uid }) => _uid === current.uid) ? current.uid : forms[0]._uid

  return (
    <>
      <div className={text ? 'h-24 md:hidden' : 'h-20 md:hidden'} aria-hidden="true" />
      <div
        ref={bar}
        data-brochure-bar
        inert={current.visible}
        className={`fixed inset-x-0 bottom-0 z-30 bg-foreground px-6 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] transition-transform duration-300 md:hidden [&_button]:w-full ${current.visible ? 'translate-y-full' : ''}`}
      >
        {text && <p className="mb-2 text-center text-sm text-background">{text}</p>}
        {/* Tutti i moduli restano montati: cambiare pulsante non chiude un modulo aperto */}
        {forms.map((form) => (
          <div key={form._uid} className={form._uid === shown ? undefined : 'hidden'}>
            <StoryblokComponent blok={{ ...form, outline: false }} />
          </div>
        ))}
      </div>
    </>
  )
}
