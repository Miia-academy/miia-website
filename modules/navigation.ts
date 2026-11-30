// "Torna indietro" of article and project pages: back to the page the visitor came from, when it is on this site.
import { useRouter } from 'next/router'
import type { MouseEvent } from 'react'

/** True when the previous history entry is a page of this site. */
function cameFromThisSite(): boolean {
  if (typeof window === 'undefined') return false
  // Next.js counts its own client-side navigations in history.state.idx
  if ((window.history.state?.idx ?? 0) > 0) return true
  if (window.history.length < 2) return false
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
