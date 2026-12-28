// Library styles first, so globals.css can override them
import 'swiper/css'
import 'swiper/css/navigation'
import '@styles/iconoir.css'
import '@styles/globals.css'
import type { AppProps } from 'next/app'
import dynamic from 'next/dynamic'
import { GoogleTagManager } from '@next/third-parties/google'
import { Analytics } from '@vercel/analytics/next'

import { storyblokInit, apiPlugin } from '@storyblok/react'
import { HeroUIProvider } from '@heroui/react'
import { ThemeProvider as NextThemesProvider } from 'next-themes'
import { DataProvider } from '@modules/context'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { captureAttribution, refreshAttributionStorage } from '@modules/attribution'
import { debugProfiloAttivo, inviaRiassunto, tracciaPagina } from '@modules/tracking'
import DebugProfilo from '@components/debugProfilo'
import { avviaContatore } from '@modules/contatore'
import { pulisciEventoAnalytics } from '@modules/web-analytics'
import SiteBanner from '@components/banners/siteBanner'

import { fontSans, fontSerif } from '@config/fonts'
import { getGtmId } from '@config/gtm'

import Page from '@components/page'
import Section from '@components/section'
import Nav from '@components/nav'
import Text from '@components/text'
import Image from '@components/image'
import Action from '@components/action'
import Field from '@components/field'
import Form from '@components/form'
import Article from '@components/article'
import List from '@components/list'
import Carousel from '@components/carousel'
import Aside from '@components/aside'
import Person from '@components/person'
import Course from '@components/course'
import Location from '@components/location'
import Video from '@components/video'
import Wrapper from '@components/wrapper'
import Alias from '@components/alias'
import Background from '@components/background'
import Gallery from '@components/gallery'
import Menu from '@components/menu'
import Process from '@components/process'
import Grid from '@components/grid'
import Project from '@components/project'
import Cover from '@components/cover'

// Mapbox is large and used on few pages: load it only where a map block appears
const Map = dynamic(() => import('@components/map'))

const components = {
  page: Page,
  article: Article,
  nav: Nav,
  list: List,
  menu: Menu,
  process: Process,
  alias: Alias,
  section: Section,
  aside: Aside,
  wrapper: Wrapper,
  carousel: Carousel,
  video: Video,
  image: Image,
  background: Background,
  gallery: Gallery,
  map: Map,
  form: Form,
  field: Field,
  text: Text,
  action: Action,
  person: Person,
  course: Course,
  location: Location,
  grid: Grid,
  project: Project,
  cover: Cover,
  business: () => null,
}

// Inizializzazione pulita per il nuovo stack REST + Draft Mode
storyblokInit({
  accessToken: process.env.NEXT_PUBLIC_STORYBLOK_PREVIEW,
  use: [apiPlugin],
  apiOptions: {
    region: 'eu', // Aggiunto: specifica 'eu' o 'us' in base a dove è hostato il tuo spazio Storyblok
  },
  components,
})

/** Banners chosen in the page ("Banner" field of Page, Article and Project), before the whole site's. */
function pageBanners(pageProps: any): string[] {
  const banner = pageProps?.story?.content?.banner
  return Array.isArray(banner) ? banner.filter((b: unknown): b is string => typeof b === 'string') : []
}

const gtmId = getGtmId()

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter()

  // Provenienza della visita: salvata all'arrivo e a ogni cambio pagina.
  useEffect(() => {
    captureAttribution()
    router.events.on('routeChangeComplete', captureAttribution)
    // Se il consenso arriva dal banner, la provenienza passa nel cookie
    // al più tardi quando la persona lascia la pagina.
    window.addEventListener('pagehide', refreshAttributionStorage)
    return () => {
      router.events.off('routeChangeComplete', captureAttribution)
      window.removeEventListener('pagehide', refreshAttributionStorage)
    }
  }, [router.events])

  // Contatore anonimo: arrivo da una campagna e scelta nel banner cookie (dopo captureAttribution).
  const bare = !!pageProps.bare
  useEffect(() => (bare ? undefined : avviaContatore()), [bare])

  // Profilo di interesse: pagine viste e lette, solo con il consenso marketing.
  // Il riassunto parte verso il cookie quando la persona chiude o cambia scheda.
  const [debugProfilo, setDebugProfilo] = useState(false)
  useEffect(() => {
    const traccia = (url?: string) => tracciaPagina(url)
    const fineVisita = () => {
      if (document.visibilityState === 'hidden') inviaRiassunto()
    }
    traccia()
    setDebugProfilo(debugProfiloAttivo())
    router.events.on('routeChangeComplete', traccia)
    document.addEventListener('visibilitychange', fineVisita)
    window.addEventListener('pagehide', fineVisita)
    return () => {
      router.events.off('routeChangeComplete', traccia)
      document.removeEventListener('visibilitychange', fineVisita)
      window.removeEventListener('pagehide', fineVisita)
    }
  }, [router.events])

  return (
    <>
      {/* Fonts for the whole page, modals included: next/font CSS is loaded only from _app */}
      <style jsx global>{`
        :root {
          --font-sans: ${fontSans.style.fontFamily};
          --font-serif: ${fontSerif.style.fontFamily};
        }
      `}</style>
      <DataProvider data={pageProps.data}>
        <HeroUIProvider>
          <NextThemesProvider attribute="class" defaultTheme="light">
            <Component {...pageProps} />
            {!pageProps.bare && <SiteBanner pageBanners={pageBanners(pageProps)} />}
          </NextThemesProvider>
        </HeroUIProvider>
      </DataProvider>
      {debugProfilo && <DebugProfilo />}
      {/* bare: pages only for screenshots (pages/creativita), no tags nor cookie banner */}
      {gtmId && !pageProps.bare && <GoogleTagManager gtmId={gtmId} />}
      {/* Vercel Web Analytics: senza cookie, per questo fuori dal consenso Iubenda */}
      {!pageProps.bare && <Analytics beforeSend={pulisciEventoAnalytics} />}
    </>
  )
}
