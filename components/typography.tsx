import type { ReactNode } from 'react'
import { Image } from '@components/ui/image'
import Link from 'next/link'
import { tv } from 'tailwind-variants'

interface TypographyComponents {
  theme?: 'primary' | 'secondary' | 'light' | 'dark'
  size?: 'small' | 'large'
  // Size class that replaces the one of every heading (see components/ui/text-styles.ts)
  heading?: string
  // Font of the titles (h1-h3): serif by default, sans for a more graphic cover
  font?: 'serif' | 'sans'
  // Size class per heading level, from the Text "Dimensione" (wins over heading)
  levels?: Partial<Record<'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6', string>>
  // Size class of the paragraphs, from the Text "Dimensione" (wins over size)
  body?: string
  error?: boolean
}

export const Typography = ({ theme, size, heading, font, levels, body, error }: TypographyComponents) => {
  const { title, subtitle, text, list, link } = classes({ font })

  return {
    h1: {
      component: ({ children }: { children?: ReactNode }) => (
        <h1
          className={title({
            class:
              levels?.h1 ?? heading ?? 'type-display',
            theme: theme,
          })}
        >
          {children}
        </h1>
      ),
    },
    h2: {
      component: ({ children }: { children?: ReactNode }) => (
        <h2
          className={title({
            class:
              levels?.h2 ?? heading ?? 'type-title-1',
            theme: theme,
          })}
        >
          {children}
        </h2>
      ),
    },
    h3: {
      component: ({ children }: { children?: ReactNode }) => (
        <h3
          className={title({
            class:
              levels?.h3 ?? heading ?? 'type-title-2',
            theme: theme,
          })}
        >
          {children}
        </h3>
      ),
    },
    h4: {
      component: ({ children }: { children?: ReactNode }) => (
        <h4
          className={subtitle({
            class:
              levels?.h4 ?? heading ?? 'type-title-4',
            theme: theme,
          })}
        >
          {children}
        </h4>
      ),
    },
    h5: {
      component: ({ children }: { children?: ReactNode }) => (
        <h5
          className={subtitle({
            class:
              levels?.h5 ?? heading ?? 'type-subtitle',
            theme: theme,
          })}
        >
          {children}
        </h5>
      ),
    },
    h6: {
      component: ({ children }: { children?: ReactNode }) => (
        <h6
          className={subtitle({
            class:
              levels?.h6 ?? heading ?? 'type-subtitle',
            theme: theme,
          })}
        >
          {children}
        </h6>
      ),
    },
    code: {
      // Per le icone, un children di tipo stringa è accettabile, ma meglio usare ReactNode e un fallback
      component: ({ children }: { children?: ReactNode }) => (
        <i
          className={`iconoir-${typeof children === 'string' ? children : 'code'} text-icon align-middle inline-block`}
        />
      ),
    },
    strong: {
      component: ({ children }: { children?: ReactNode }) => (
        <strong className={text({ class: 'font-semibold', theme: theme })}>
          {children}
        </strong>
      ),
    },
    a: {
      component: ({ href, children }: { href?: string; children?: ReactNode }) => (
        <Link className={link({ theme: theme })} href={href || '#'}>
          {children}
        </Link>
      ),
    },
    p: {
      component: ({ children }: { children?: ReactNode }) => (
        <p className={text({ error: error, theme: theme, size: body ? undefined : size, class: body })}>
          {children}
        </p>
      ),
    },
    ul: {
      component: ({ children }: { children?: ReactNode }) => (
        <ul className={list({ theme: theme })}>{children}</ul>
      ),
    },
    hr: {
      component: () => <hr className="max-w-1/3" />,
    },
    img: {
      component: ({
        src,
        alt,
        title,
      }: {
        src?: string
        alt?: string
        title?: string
      }) => (
        <Image
          removeWrapper
          src={src || ''}
          alt={alt || ''}
          title={title}
          width="100%"
        />
      ),
    },
  }
}

const classes = tv({
  slots: {
    title: 'font-serif break-words',
    subtitle: 'font-sans',
    text: 'font-sans',
    list: 'list-disc list-outside ml-4 md:ml-6', // Aggiunto un leggero margine sinistro per le liste
    // underlined: links inside a text must be recognisable without hovering
    link: 'underline underline-offset-2 decoration-1 hover:decoration-2',
  },
  variants: {
    font: {
      serif: {},
      // Sans: titoli in Montserrat e testo in Playfair, con più interlinea per leggerlo bene
      sans: { title: 'font-sans tracking-tight', text: 'font-serif leading-[1.7]', list: 'font-serif leading-[1.7]' },
    },
    theme: {
      primary: {
        title: 'text-primary',
        subtitle: 'text-primary',
        text: 'text-primary',
        list: 'text-primary marker:text-primary',
        link: 'text-primary',
      },
      secondary: {
        title: 'text-secondary',
        subtitle: 'text-secondary',
        text: 'text-secondary',
        list: 'text-secondary marker:text-secondary',
        link: 'text-secondary',
      },
      dark: {
        title: 'text-white',
        subtitle: 'text-neutral-100',
        text: 'text-neutral-300',
        list: 'text-neutral-300 marker:text-neutral-300',
        link: 'text-neutral-100',
      },
      light: {
        title: 'text-neutral-950',
        subtitle: 'text-neutral-900',
        text: 'text-neutral-700',
        list: 'text-neutral-700 marker:text-neutral-700',
        link: 'text-neutral-900',
      },
    },
    error: {
      true: {
        text: 'text-danger',
      },
    },
    size: {
      small: {
        text: 'type-body-sm',
      },
      large: {
        text: 'type-body-lg',
      },
    },
  },
})