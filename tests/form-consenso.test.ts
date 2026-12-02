import { afterEach, describe, expect, it, vi } from 'vitest'

// Consenso a profilazione e marketing che il modulo manda a /api/crm:
// la casella spuntata ora oppure la finalità 5 (marketing) già accettata nel banner Iubenda.
import { profilingConsent } from '@components/form'
import { IUBENDA_COOKIE_POLICY_ID } from '@modules/consent'

function iubenda(value: unknown) {
  vi.stubGlobal('document', {
    cookie: `_iub_cs-${IUBENDA_COOKIE_POLICY_ID}=${encodeURIComponent(JSON.stringify(value))}`,
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('profilingConsent', () => {
  it('casella spuntata: consenso dato', () => {
    vi.stubGlobal('document', { cookie: '' })
    expect(profilingConsent(true)).toBe(true)
  })

  it('casella non spuntata e nessuna scelta nel banner: niente consenso', () => {
    vi.stubGlobal('document', { cookie: '' })
    expect(profilingConsent(false)).toBe(false)
  })

  it('marketing già accettato nel banner: consenso dato anche senza casella', () => {
    iubenda({ purposes: { '4': true, '5': true } })
    expect(profilingConsent(false)).toBe(true)
  })

  it('solo misurazione accettata nel banner: niente consenso', () => {
    iubenda({ purposes: { '4': true, '5': false } })
    expect(profilingConsent(false)).toBe(false)
  })
})
