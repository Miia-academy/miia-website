// "Torna indietro" of article and project pages: back to the page the visitor came from, when it is on this site.
import Router, { useRouter } from 'next/router'
import type { MouseEvent } from 'react'

// Browsers without the Navigation API: key that Next.js gave to the history entry the visitor
// landed on, taken when the first in-site navigation starts. Other entries were added by the site.
let landingKey: string | undefined
if (typeof window !== 'undefined') {
  Router.events.on('routeChangeStart', () => {
    landingKey ??= window.history.state?.key
  })
}

/** True when the previous history entry is a page of this site. */
export function cameFromThisSite(): boolean {
  if (typeof window === 'undefined') return false
  // Navigation API: it only sees the entries of this site, so "can go back" is the exact answer
  const navigation = (window as { navigation?: { canGoBack?: boolean } }).navigation
  if (typeof navigation?.canGoBack === 'boolean') return navigation.canGoBack

  if (window.history.length < 2) return false
  if (landingKey && window.history.state?.key !== landingKey) return true
  try {
    return new URL(document.referrer).origin === window.location.origin
  } catch {
    return false
  }
}

/** Click handler for a back link: goes back in history when possible, otherwise follows the link's href. */
export function useGoBack() {
  const router = useRouter()
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (!cameFromThisSite()) return
    event.preventDefault()
    router.back()
  }
}
