import type { NextConfig } from 'next'
import { redirectCorsi } from './config/corsi'
import { redirectVecchi } from './config/redirect-vecchi'

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: true,
  // Tag Manager only in production (see config/gtm.ts)
  env: {
    GTM_ENABLED: process.env.VERCEL_ENV === 'production' ? 'on' : 'off',
  },
  // Image source
  images: {
    formats: ['image/webp'],
    qualities: [60],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'a.storyblok.com',
      },
    ],
  },
  // Iubenda
  transpilePackages: ['@mep-agency/next-iubenda'],
  // Redirects
  async redirects() {
    return [
      // Pagine corso spostate sotto corsi/ con il nome nuovo (config/corsi.ts)
      ...redirectCorsi(),
      // Indirizzi del sito precedente ancora in Google (config/redirect-vecchi.ts)
      ...redirectVecchi(),
      // Basic redirect
      // {
      //   source: '/',
      //   destination: 'https://madeinitalyacademy.com/',
      //   permanent: true,
      // },
      // // Wildcard path matching
      // {
      //   source: '/blog/:slug',
      //   destination: '/news/:slug',
      //   permanent: true,
      // },
    ]
  },
}

export default nextConfig
