import { tv } from 'tailwind-variants'

/**
 * Velatura e sfocatura tra la foto dello Sfondo e i testi, per leggerli bene.
 *
 * - Effetto: la forma (lato sinistro, lato destro, dal basso, centrale, uniforme).
 * - Velatura: quanto copre (bassa, media, alta). Il colore segue il tema,
 *   scuro sul tema scuro e chiaro sul tema chiaro.
 * - Sfocatura: sfoca la foto con la stessa forma, più forte dove la velatura
 *   è più piena (al centro con Centrale, verso il lato con Lato sinistro).
 *
 * Se i campi nuovi sono vuoti vale la vecchia Velatura dello Sfondo
 * (di lato, dal basso, uniforme, nessuna), con la copertura di oggi.
 */
export type VeilEffect = 'left' | 'right' | 'bottom' | 'center' | 'full'
type VeilAmount = 'low' | 'medium' | 'high'

interface VeilFields {
  effect?: unknown
  veil?: unknown
  blur?: unknown
  overlay?: unknown
}

const EFFECTS: VeilEffect[] = ['left', 'right', 'bottom', 'center', 'full']
const AMOUNTS: VeilAmount[] = ['low', 'medium', 'high']
const LEGACY: Record<string, VeilEffect | 'none'> = { side: 'left', bottom: 'bottom', full: 'full', none: 'none' }

const pick = <T extends string>(value: unknown, allowed: T[]): T | undefined =>
  allowed.includes(value as T) ? (value as T) : undefined

/** Forma, copertura e sfocatura dai campi dello Sfondo; null se non c'è velatura. */
export function veilOf(background: VeilFields) {
  const legacy = typeof background.overlay === 'string' ? LEGACY[background.overlay] : undefined
  const effect = pick(background.effect, EFFECTS) ?? legacy ?? 'left'
  if (effect === 'none') return null
  return {
    effect,
    // Vuoto: la copertura di oggi
    amount: pick(background.veil, AMOUNTS) ?? 'high',
    blur: pick(background.blur, AMOUNTS),
  }
}

export function Veil({ background, dark }: { background: VeilFields; dark: boolean }) {
  const veil = veilOf(background)
  if (!veil) return null
  return (
    <>
      {veil.blur && <div className={blurClasses({ effect: veil.effect, blur: veil.blur })} />}
      <div className={veilClasses({ effect: veil.effect, amount: veil.amount, dark })} />
    </>
  )
}

// Colori dark e light di tailwind.config.ts, scritti per intero nei gradienti radiali
const veilClasses = tv({
  base: 'pointer-events-none absolute inset-0 -z-10',
  variants: {
    effect: {
      left: 'bg-gradient-to-r md:to-60%',
      right: 'bg-gradient-to-l md:to-60%',
      bottom: 'bg-gradient-to-t to-70%',
      center: '',
      full: '',
    },
    dark: {
      true: 'mix-blend-multiply',
      false: 'mix-blend-screen',
    },
    amount: {
      low: 'opacity-50',
      medium: 'opacity-75',
      high: 'opacity-100',
    },
  },
  compoundVariants: [
    { effect: ['left', 'right', 'bottom'], dark: true, class: 'from-dark' },
    { effect: ['left', 'right', 'bottom'], dark: false, class: 'from-light' },
    { effect: 'center', dark: true, class: 'bg-[radial-gradient(circle_at_center,#0a0a0ad4_0%,transparent_70%)]' },
    { effect: 'center', dark: false, class: 'bg-[radial-gradient(circle_at_center,#ffffffb3_0%,transparent_70%)]' },
    // Uniforme: come la vecchia, nera al 50% o bianca al 60% con copertura alta
    { effect: 'full', dark: true, class: 'bg-black/50' },
    { effect: 'full', dark: false, class: 'bg-white/60' },
  ],
})

const blurClasses = tv({
  base: 'pointer-events-none absolute inset-0 -z-10',
  variants: {
    effect: {
      left: '[mask-image:linear-gradient(to_right,black,transparent_60%)]',
      right: '[mask-image:linear-gradient(to_left,black,transparent_60%)]',
      bottom: '[mask-image:linear-gradient(to_top,black,transparent_70%)]',
      center: '[mask-image:radial-gradient(circle_at_center,black,transparent_75%)]',
      full: '',
    },
    blur: {
      low: 'backdrop-blur-sm',
      medium: 'backdrop-blur-md',
      high: 'backdrop-blur-xl',
    },
  },
})
