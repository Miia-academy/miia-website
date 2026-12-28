import { StoryblokComponent } from '@storyblok/react'
import { BROCHURE_CONTENTS, firstBrochureForm } from '@modules/brochure-bar'

/**
 * Barra fissa in basso, solo sul telefono, con il primo modulo brochure della
 * pagina. Lo spazio vuoto lascia leggere la fine della pagina sopra la barra.
 */
export default function BrochureBar({ blocks }: { blocks: unknown }) {
  const form = firstBrochureForm(blocks)
  if (!form) return null
  return (
    <>
      <div className="h-24 md:hidden" aria-hidden="true" />
      <div
        data-brochure-bar
        className="fixed inset-x-0 bottom-0 z-30 bg-foreground px-6 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:hidden [&_button]:w-full"
      >
        <p className="mb-2 text-center text-sm text-background">{BROCHURE_CONTENTS}</p>
        <StoryblokComponent blok={form} />
      </div>
    </>
  )
}
