import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang='it' className='scroll-pt-14 scroll-smooth hide-scrollbar'>
      <Head>
        {/* Proprietà del sito in Bing Webmaster Tools: va lasciato anche dopo la verifica */}
        <meta name="msvalidate.01" content="4357A77603A7D43EF9CA1D3CC70C6E89" />
      </Head>
      <body
        className='font-sans light text-foreground bg-background min-h-screen'
      >
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
